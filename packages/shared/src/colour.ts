/**
 * A plain colour word for any hex colour, for describing RGB lighting to an image model ("#3b82f6" → "blue").
 * Picks by hue, with white, grey and black for colours with little saturation or light.
 */
export function colourWord(hex: string): string {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) return 'coloured';
  let h6 = m[1]!;
  if (h6.length === 3) h6 = [...h6].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h6.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (l < 0.1) return 'black';
  if (s < 0.18) return l > 0.8 ? 'white' : 'grey';
  if (l > 0.85) return 'white';
  let hue = 0;
  if (max === r) hue = ((g - b) / d) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  const names: [number, string][] = [
    [12, 'red'],
    [40, 'orange'],
    [65, 'yellow'],
    [150, 'green'],
    [205, 'cyan'],
    [255, 'blue'],
    [285, 'purple'],
    [335, 'pink'],
    [360, 'red'],
  ];
  return names.find(([end]) => hue < end)![1];
}
