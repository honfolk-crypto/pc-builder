"""Put part pictures on plain white: finds pictures whose edges aren't white (a scene, a coloured backdrop) and cuts
the product out with rembg, then puts it on white with a small margin. Run on GitHub via request.txt:
  cutout.py run       every picture under apps/web/public/parts/{icecat,maker}/ that isn't on white already
  cutout.py <slug>    only pictures whose file name starts with this
Before/after previews go to tools/pictures/cutout-preview/ so a person can check them."""
import io, os, sys, json
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIRS = [os.path.join(ROOT, 'apps/web/public/parts', d) for d in ('icecat', 'maker', 'commons')]
PREVIEW = os.path.join(ROOT, 'tools/pictures/cutout-preview')

def on_white(img):
    """True when nearly all of the outer 4% border is white or very light grey (or transparent)."""
    im = img.convert('RGBA')
    w, h = im.size
    b = max(2, int(min(w, h) * 0.04))
    px = im.load()
    pts = [(x, y) for x in range(0, w, 3) for y in list(range(0, b)) + list(range(h - b, h))]
    pts += [(x, y) for y in range(0, h, 3) for x in list(range(0, b)) + list(range(w - b, w))]
    good = sum(1 for (x, y) in pts if px[x, y][3] < 20 or min(px[x, y][:3]) >= 232)
    return good / len(pts) >= 0.93

def to_white(rgba, margin=0.05):
    bbox = rgba.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    w, h = rgba.size
    side = int(max(w, h) * (1 + 2 * margin))
    out = Image.new('RGB', (side, side), (255, 255, 255))
    out.paste(rgba, ((side - w) // 2, (side - h) // 2), rgba)
    out.thumbnail((600, 600))
    return out

def main(arg):
    from rembg import remove, new_session
    session = new_session('isnet-general-use')
    os.makedirs(PREVIEW, exist_ok=True)
    done, kept = [], []
    for d in DIRS:
        if not os.path.isdir(d):
            continue
        for name in sorted(os.listdir(d)):
            if not name.lower().endswith(('.webp', '.jpg', '.jpeg', '.png')):
                continue
            if arg != "run" and not os.path.join(os.path.basename(d), name).startswith(arg):
                continue
            path = os.path.join(d, name)
            img = Image.open(path)
            img.load()
            if arg == 'run' and on_white(img):
                kept.append(name)
                continue
            cut = remove(img.convert('RGB'), session=session, post_process_mask=True)
            area = sum(1 for a in cut.getchannel('A').tobytes() if a > 24) / (cut.width * cut.height)
            if area < 0.03:
                print(f'  ✗ {name}: cut-out found almost nothing, left as it was')
                continue
            out = to_white(cut)
            out.save(path, quality=85) if not name.endswith('.webp') else out.save(path, 'WEBP', quality=82)
            before = ImageOps.contain(img.convert('RGB'), (260, 260))
            after = ImageOps.contain(out, (260, 260))
            sheet = Image.new('RGB', (530, 270), (128, 128, 128))
            sheet.paste(before, (5, 5)); sheet.paste(after, (270, 5))
            sheet.save(os.path.join(PREVIEW, os.path.splitext(name)[0] + '.jpg'), quality=80)
            done.append(os.path.relpath(path, ROOT))
            print(f'  ✓ {name}')
    print(f'Cut out {len(done)} picture(s); {len(kept)} were already on white.')
    with open(os.path.join(ROOT, 'tools/pictures/cutout-done.json'), 'w') as f:
        json.dump(done, f, indent=1)

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'run')
