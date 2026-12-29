import { MapDigest } from "../../engine/MapDigest";

/** Browser-only qualification evidence: a retained loaded map is preferred.
 * Official singleplayer maps normally omit that debug handle, so verify the
 * exact installed source path against the active match's lobby size and CRC.
 * Record which source supplied the SHA rather than claiming byte-for-byte
 * live-handle evidence if only the immutable installed source was available.
 */
interface MapBytes { getBytes(): Uint8Array }
export async function verifyOwnedMapEvidence(
    filename: string,
    matchDigest: string,
    matchSize: number,
    loaded: MapBytes | undefined,
    readInstalled: (filename: string) => Promise<MapBytes | undefined>,
) {
    if (!filename || !matchDigest || !Number.isSafeInteger(matchSize) || matchSize <= 0)
        throw new Error("Live match has no exact map identity, digest or size");
    const raw = loaded ?? await readInstalled(filename);
    if (!raw) throw new Error("No exact owned map bytes for active map " + filename);
    const bytes = raw.getBytes();
    const crc = MapDigest.compute(raw);
    if (crc.toLowerCase() !== matchDigest.toLowerCase() || bytes.byteLength !== matchSize)
        throw new Error("Owned map bytes do not match the active lobby CRC and byte length: " + filename);
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)),
        b => b.toString(16).padStart(2, "0")).join("");
    return { digest, crc, bytes: bytes.byteLength,
        source: loaded ? "loaded-map-handle" : "exact-installed-source-verified-against-match-crc" };
}
