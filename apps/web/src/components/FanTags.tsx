import type { FanSpecs, PartDto } from '@pcbuilder/shared';

/** Blade direction and pack size tags for a catalogue fan. */
export function FanTags({ part }: { part: PartDto }) {
  if (part.category !== 'fan') return null;
  const f = part.specs as unknown as FanSpecs;
  return (
    <>
      {f.rev ? (
        <span className="tag rev" title="Reverse blade: air goes in at the strut side and out at the open blade side, so the blades can face into the case on a bottom or side intake">Reverse blade</span>
      ) : (
        <span className="tag std" title="Standard (forward) blade: air goes in at the open blade side and out past the struts">Standard blade</span>
      )}
      {f.n > 1 && <span className="tag pack" title={`One box holds ${f.n} fans, so it fills ${f.n} fan spots`}>{f.n} pack</span>}
    </>
  );
}

/** "Reverse" or "Standard" for a fan's blades. */
export const bladeWord = (part: PartDto | null | undefined) => ((part?.specs as unknown as FanSpecs | undefined)?.rev ? 'Reverse blade' : 'Standard blade');
