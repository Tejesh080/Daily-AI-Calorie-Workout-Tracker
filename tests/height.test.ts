import { describe, expect, it } from 'vitest';
import { cmFromBoxes, cmToFtIn, ftInToCm, heightUnit, splitFeet } from '../src/height';
import { defaultState, migrate } from '../src/state';

describe('height in feet and inches', () => {
  it('5 ft 9 in is 175.3 cm', () => {
    expect(ftInToCm(5, 9)).toBe(175.3);
    expect(ftInToCm(6, 0)).toBe(182.9);
    expect(ftInToCm(5, 0)).toBe(152.4);
  });
  it('175 cm is 5 ft 8.9 in, and a round-up carries into the feet', () => {
    expect(cmToFtIn(175)).toEqual({ ft: 5, inch: 8.9 });
    expect(cmToFtIn(152.4)).toEqual({ ft: 5, inch: 0 });
    expect(cmToFtIn(182.8)).toEqual({ ft: 6, inch: 0 });
    expect(cmToFtIn(0)).toBeNull();
  });
  it('the hidden cm value follows the ft and in boxes', () => {
    expect(cmFromBoxes('5', '9')).toBe('175.3');
    expect(cmFromBoxes('5', '')).toBe('152.4');
    expect(cmFromBoxes('5', '8.9')).toBe('175');
    expect(cmFromBoxes('', '9')).toBe('');
    expect(cmFromBoxes('x', '9')).toBe('');
    expect(cmFromBoxes('5', '12')).toBe('');
    expect(cmFromBoxes('5', '-1')).toBe('');
  });
  // "5.9" is how 5 feet 9 inches is often written in India. Read as 5.9 feet it was a person 4.5 cm taller.
  it('5.9 in the feet box is 5 feet 9 inches, not 5.9 feet', () => {
    expect(splitFeet('5.9', '')).toEqual({ ft: '5', inch: '9' });
    expect(splitFeet('5,11', '')).toEqual({ ft: '5', inch: '11' });
    expect(splitFeet('5.10', ' ')).toEqual({ ft: '5', inch: '10' });
    expect(cmFromBoxes('5.9', '')).toBe('175.3');
    expect(cmFromBoxes('5.10', '')).toBe('177.8');
    for (const [ft, inch] of [['5', '9'], ['5.12', ''], ['5.9', '3'], ['5', ''], ['', '']]) expect(splitFeet(ft, inch), `${ft} ${inch}`).toBeNull();
    // What cannot be a height in feet and inches is asked for again, never guessed.
    expect(cmFromBoxes('5.12', '')).toBe('');
    expect(cmFromBoxes('5.9', '3')).toBe('');
  });
  it('the unit pref defaults to cm and survives an old or damaged save', () => {
    expect(heightUnit(defaultState().prefs)).toBe('cm');
    const s = defaultState();
    s.prefs.heightUnit = 'ftin';
    expect(migrate(JSON.parse(JSON.stringify(s))).prefs.heightUnit).toBe('ftin');
    const old: any = JSON.parse(JSON.stringify(defaultState()));
    delete old.prefs.heightUnit;
    expect(migrate(old).prefs.heightUnit).toBeUndefined();
    old.prefs.heightUnit = 'furlongs';
    expect(migrate(old).prefs.heightUnit).toBeUndefined();
    expect(heightUnit(migrate(old).prefs)).toBe('cm');
  });
});
