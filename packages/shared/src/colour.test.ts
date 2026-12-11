import { describe, expect, it } from 'vitest';
import { colourWord } from './colour';
import { describeLcdContent } from './pump';

describe('colour words for the AI photo description', () => {
  it('names common RGB colours', () => {
    expect(colourWord('#ff0000')).toBe('red');
    expect(colourWord('#3b82f6')).toBe('blue');
    expect(colourWord('#22c55e')).toBe('green');
    expect(colourWord('#a855f7')).toBe('purple');
    expect(colourWord('#ec4899')).toBe('pink');
    expect(colourWord('#f97316')).toBe('orange');
    expect(colourWord('#38bdf8')).toBe('cyan');
    expect(colourWord('#ffffff')).toBe('white');
    expect(colourWord('#000000')).toBe('black');
    expect(colourWord('#888888')).toBe('grey');
    expect(colourWord('#fff')).toBe('white');
    expect(colourWord('nope')).toBe('coloured');
  });

  it('names a pump screen colour that is not one of the presets', () => {
    expect(describeLcdContent({ show: 'text', text: 'HI', color: '#00ff00' })).toContain('green');
  });
});
