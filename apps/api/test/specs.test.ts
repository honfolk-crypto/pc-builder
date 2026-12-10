import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { specSchemas } from '../src/routes/admin';

const parts: { slug: string; category: keyof typeof specSchemas; specs: unknown }[] = JSON.parse(
  readFileSync(new URL('../../../packages/shared/data/parts.json', import.meta.url), 'utf8'),
);

describe('admin part specs', () => {
  it('accepts every part in parts.json without dropping any field', () => {
    const bad: string[] = [];
    for (const p of parts) {
      const r = specSchemas[p.category].safeParse(p.specs);
      if (!r.success) bad.push(`${p.slug}: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
      else if (JSON.stringify(Object.keys(r.data).sort()) !== JSON.stringify(Object.keys(p.specs as object).sort())) bad.push(`${p.slug}: fields dropped`);
    }
    expect(bad).toEqual([]);
  });
});
