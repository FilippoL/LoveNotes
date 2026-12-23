// A voice note is "LNV1", a bar count, one byte per bar, then the m4a file.
const MAGIC = [76, 78, 86, 49];

export function packVoice(audio: Uint8Array, bars: number[]): Uint8Array {
  const out = new Uint8Array(MAGIC.length + 1 + bars.length + audio.length);
  out.set(MAGIC);
  out[MAGIC.length] = bars.length;
  out.set(bars.map((bar) => Math.round(bar * 255)), MAGIC.length + 1);
  out.set(audio, MAGIC.length + 1 + bars.length);
  return out;
}

/** Older notes are a bare m4a file and have no bars. */
export function unpackVoice(data: Uint8Array): { audio: Uint8Array; bars: number[] } {
  if (!MAGIC.every((byte, i) => data[i] === byte)) return { audio: data, bars: [] };
  const start = MAGIC.length + 1;
  const count = data[MAGIC.length];
  return {
    audio: data.slice(start + count),
    bars: Array.from(data.slice(start, start + count), (byte) => byte / 255),
  };
}

/** Meter levels are decibels, roughly -60 (quiet) to 0 (loud). */
export function toBars(levels: number[], count: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    if (!levels.length) return 0;
    const from = Math.floor((i * levels.length) / count);
    const slice = levels.slice(from, Math.max(from + 1, Math.floor(((i + 1) * levels.length) / count)));
    const peak = Math.max(...slice);
    return Math.min(1, Math.max(0, (peak + 60) / 60));
  });
}
