import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, buildPhotoUrl, type SavedBuild } from '../api';
import { shrinkPicture, useCoverCandidate } from '../lib/coverPhoto';
import { useDialog } from '../lib/useDialog';

type Cover = { kind: 'keep' } | { kind: 'none' } | { kind: 'new'; image: string; from: 'ai' | 'upload' };

/**
 * List a saved build in the gallery (or take it out): a name to show, a short write-up and a cover picture, which can
 * be the AI photo on show in the 3D view or a photo of the real PC.
 */
export function ShareDialog({ build, onClose, onShared }: { build: SavedBuild; onClose: () => void; onShared: (b: SavedBuild) => void }) {
  const was = build.share;
  const ai = useCoverCandidate();
  const [author, setAuthor] = useState(was.author ?? '');
  const [description, setDescription] = useState(was.description ?? '');
  const [cover, setCover] = useState<Cover>(was.hasPhoto ? { kind: 'keep' } : ai ? { kind: 'new', image: ai, from: 'ai' } : { kind: 'none' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SavedBuild | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useDialog(boxRef, onClose);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    try {
      setCover({ kind: 'new', image: await shrinkPicture(file), from: 'upload' });
      setError(null);
    } catch {
      setError('That file could not be read as a picture. Try a JPEG or PNG.');
    }
  };

  const submit = async (makePublic: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const photo = cover.kind === 'keep' ? undefined : cover.kind === 'none' ? null : await shrinkPicture(cover.image);
      const res = await api.shareBuild(build.slug, { public: makePublic, author: author.trim() || undefined, description: description.trim() || undefined, photo });
      onShared(res);
      if (makePublic) setDone(res);
      else onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not share the build');
    } finally {
      setBusy(false);
    }
  };

  const preview = cover.kind === 'keep' ? buildPhotoUrl(build.slug, build.updatedAt) : cover.kind === 'new' ? cover.image : null;
  const link = `${window.location.origin}/builds/${build.slug}`;

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className="box narrow share-dialog" role="dialog" aria-modal="true" aria-label="Share in the gallery">
        <div className="mh">
          <h2 style={{ margin: 0 }}>{done ? 'Shared in the gallery' : was.public ? 'Gallery listing' : 'Share in the gallery'}</h2>
          <button className="ghost icon" onClick={onClose} aria-label="Close" title="Close"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
        </div>
        {done ? (
          <>
            <p>“{done.name}” is in the gallery. Anyone who can open the site can see it, like it and copy it into their own builder.</p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn pri" to={`/builds/${done.slug}`} onClick={onClose}>See its page</Link>
              <button onClick={() => navigator.clipboard?.writeText(link).catch(() => {})}>Copy link</button>
              <Link className="btn" to="/builds" onClick={onClose}>Browse the gallery</Link>
            </div>
          </>
        ) : (
          <>
            <p className="hint" style={{ marginTop: 0 }}>
              Your build gets its own page in the gallery with its parts, price and cover picture. Other people can like it or open a copy in their builder; they can't change yours. Your email is never shown.
            </p>
            <label htmlFor="sh-author">Name to show (optional)</label>
            <input id="sh-author" type="text" maxLength={40} placeholder="Anonymous builder" value={author} onChange={(e) => setAuthor(e.target.value)} />
            <label htmlFor="sh-desc">About this build (optional)</label>
            <textarea id="sh-desc" rows={3} maxLength={600} placeholder="What it's for, why you picked these parts, how it runs…" value={description} onChange={(e) => setDescription(e.target.value)} style={{ width: '100%', resize: 'vertical' }} />
            <label>Cover picture</label>
            <div className="cover-pick">
              <div className="cover-prev">{preview ? <img src={preview} alt="Cover picture" /> : <span className="hint">No picture: the case is shown instead</span>}</div>
              <div className="cover-opts">
                {was.hasPhoto && <button className={cover.kind === 'keep' ? 'on' : ''} onClick={() => setCover({ kind: 'keep' })}>Keep current picture</button>}
                {ai && <button className={cover.kind === 'new' && cover.from === 'ai' ? 'on' : ''} onClick={() => setCover({ kind: 'new', image: ai, from: 'ai' })}>Use my AI photo</button>}
                <label className={`btn file${cover.kind === 'new' && cover.from === 'upload' ? ' on' : ''}`} style={{ margin: 0 }}>
                  Upload a photo of the real PC
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => upload(e.target.files?.[0])} hidden />
                </label>
                <button className={cover.kind === 'none' ? 'on' : ''} onClick={() => setCover({ kind: 'none' })}>No picture</button>
                {!ai && !was.hasPhoto && <p className="hint small" style={{ margin: 0 }}>Tip: make an AI photo in the 3D view first and it shows up here.</p>}
              </div>
            </div>
            {error && <div className="chk bad">{error}</div>}
            <div className="row" style={{ gap: 8, marginTop: 16, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {was.public && <button className="danger" disabled={busy} onClick={() => submit(false)}>Take out of the gallery</button>}
              <button className="pri" disabled={busy} onClick={() => submit(true)}>{busy ? 'Sharing…' : was.public ? 'Save changes' : 'Share in the gallery'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
