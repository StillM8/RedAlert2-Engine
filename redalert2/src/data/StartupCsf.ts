import { CsfFile } from './CsfFile';
import { VirtualFile } from './vfs/VirtualFile';

const CSF_MAGIC = 0x43534620; // " FSC" as little-endian bytes
const HEADER_BYTES = 24;

/** Only the optional HTTP startup table, before the installed game VFS exists. */
export async function fetchOptionalStartupCsf(
    name: string,
    request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<CsfFile | undefined> {
    // A wildcard Accept can make a development/static host return index.html
    // with HTTP 200 for a missing asset. Check the bytes even on such hosts.
    const response = await request('/' + name, { headers: { Accept: 'application/octet-stream' } });
    if (response.status === 404 || response.status === 410) return undefined;
    if (!response.ok) throw new Error(`CSF request failed: HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength < HEADER_BYTES) return undefined;
    const header = new DataView(bytes);
    if (header.getUint32(0, true) !== CSF_MAGIC) return undefined;
    const labels = header.getInt32(8, true);
    // Each label has at least a four-byte magic, pair count and name length.
    if (labels < 0 || labels > Math.floor((bytes.byteLength - HEADER_BYTES) / 12)) return undefined;
    return new CsfFile(VirtualFile.fromBytes(bytes, name));
}
