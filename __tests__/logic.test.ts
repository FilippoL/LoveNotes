import { packVoice, toBars, unpackVoice } from '../services/media';
import { isNewNote, remainingMs } from '../services/timing';

test('voice payload keeps the recording and its bars', () => {
  const audio = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
  const out = unpackVoice(packVoice(audio, [0, 0.5, 1]));
  expect(Array.from(out.audio)).toEqual(Array.from(audio));
  expect(out.bars.map((b) => Math.round(b * 10) / 10)).toEqual([0, 0.5, 1]);
});

test('a recording from an older build still opens, with no bars', () => {
  const old = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
  expect(unpackVoice(old)).toEqual({ audio: old, bars: [] });
});

test('meter levels become a fixed number of bars between 0 and 1', () => {
  expect(toBars([-60, -60, 0, 0], 2)).toEqual([0, 1]);
  expect(toBars([-160, 10], 2)).toEqual([0, 1]);
  expect(toBars([], 3)).toEqual([0, 0, 0]);
  expect(toBars([-30], 4)).toHaveLength(4);
});

test('cooldown counts from server time', () => {
  expect(remainingMs(1000, 1000)).toBe(15 * 60 * 1000);
  expect(remainingMs(0, 15 * 60 * 1000 + 1)).toBe(0);
});

test('only notes newer than the last seen one are announced', () => {
  expect(isNewNote(5, null)).toBe(false); // first check after install
  expect(isNewNote(5, 5)).toBe(false);
  expect(isNewNote(6, 5)).toBe(true);
});
