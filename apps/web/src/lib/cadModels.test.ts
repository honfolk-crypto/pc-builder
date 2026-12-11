import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Part } from '@pcbuilder/shared';
import { CAD_MODELS } from './cadModels';

const parts: Part[] = JSON.parse(readFileSync(new URL('../../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const pub = fileURLToPath(new URL('../../public/models/', import.meta.url));

describe('maker CAD models', () => {
  it('point at catalogue fans of the right size, with a small file', () => {
    for (const [slug, e] of Object.entries(CAD_MODELS)) {
      const p = parts.find((x) => x.slug === slug);
      expect(p, slug).toBeDefined();
      expect(p!.category).toBe('fan');
      expect((p!.specs as { size: number }).size, slug).toBe(e.size);
      const f = pub + e.file;
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size, f).toBeLessThan(200_000);
    }
  });
});
