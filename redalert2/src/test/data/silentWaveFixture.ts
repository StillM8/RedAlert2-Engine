/** A duration marker filled exclusively with PCM zeroes, not a recording. */
export function silentWaveFixture(frames = 800): Uint8Array {
    const out = new Uint8Array(44 + frames * 2), v = new DataView(out.buffer);
    const text = (offset: number, s: string) => out.set(new TextEncoder().encode(s), offset);
    text(0, "RIFF"); v.setUint32(4, out.length - 8, true); text(8, "WAVE"); text(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 16000, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data");
    v.setUint32(40, frames * 2, true); return out;
}
