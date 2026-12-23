// An opt-in, local-only original RA2/YR skirmish fixture. Do not write a manifest into
// the player's install, expose its directory listing, or send retail files
// through the development server. Only the ephemeral browser may read them.
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

export type RetailProfile = 'ra2' | 'yr';

// Most YR installations also contain every RA2 archive. Expose only the
// requested retail edition: presence of MD or MO files is not opt-in.
const ra2Required = ['language.mix', 'multi.mix', 'ra2.mix'];
const ra2Optional = ['maps01.mix', 'maps02.mix', 'theme.mix'];
const profiles = {
    ra2: { required: ra2Required, optional: ra2Optional },
    yr: {
        required: [...ra2Required, 'langmd.mix', 'multimd.mix', 'ra2md.mix'],
        optional: [...ra2Optional, 'mapsmd03.mix', 'thememd.mix'],
    },
} satisfies Record<RetailProfile, { required: string[]; optional: string[] }>;

export async function startRetailSource(root: string, appOrigin: string, profile: RetailProfile = 'ra2') {
    if (profile !== 'ra2' && profile !== 'yr') throw new Error('Retail profile must be exactly ra2 or yr.');
    const origin = new URL(appOrigin);
    if (!['http:', 'https:'].includes(origin.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
        throw new Error('A local retail source requires a loopback game URL.');
    const { required, optional } = profiles[profile];
    const allowed = new Set([...required, ...optional]);
    const seen = new Set<string>();
    const files = new Map<string, { path: string; dev: bigint; ino: bigint; size: bigint }>();
    for (const entry of await readdir(root, { withFileTypes: true })) {
        const name = entry.name.toLowerCase();
        if (!allowed.has(name)) continue;
        if (seen.has(name)) throw new Error(`Ambiguous casing for ${name}.`);
        seen.add(name);
        if (!entry.isFile()) continue;
        const path = join(root, entry.name);
        const info = await lstat(path, { bigint: true });
        if (info.isFile()) files.set(name, { path, dev: info.dev, ino: info.ino, size: info.size });
    }
    for (const name of required) if (!files.has(name)) throw new Error(`Missing required ${profile} archive: ${name}.`);
    const prefix = '/' + randomUUID() + '/';
    const manifest = JSON.stringify({ files: [...files.keys()].sort() });
    const server = createServer(async (req, res) => {
        // No wildcard CORS: visits by unrelated websites and direct requests
        // without the expected page origin do not receive any game bytes.
        if (req.method !== 'GET' || req.headers.origin !== origin.origin || !req.url?.startsWith(prefix)) {
            res.writeHead(403).end(); return;
        }
        const name = req.url.slice(prefix.length);
        const headers = { 'Access-Control-Allow-Origin': origin.origin, 'Cross-Origin-Resource-Policy': 'cross-origin',
            'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
        if (name === 'manifest.json') {
            res.writeHead(200, { ...headers, 'Content-Type': 'application/json' }).end(manifest); return;
        }
        const file = files.get(name);
        if (!file) { res.writeHead(404).end(); return; }
        // The user's files can change while the browser is running. Refuse
        // relocated/replaced archives; stream from the verified open file,
        // not a path looked up again after the check.
        let handle: Awaited<ReturnType<typeof open>> | undefined;
        try {
            handle = await open(file.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
            const info = await handle.stat({ bigint: true });
            if (!info.isFile() || info.dev !== file.dev || info.ino !== file.ino || info.size !== file.size) {
                res.writeHead(404).end(); return;
            }
            const stream = handle.createReadStream();
            handle = undefined; // the stream now owns and closes this descriptor
            if (res.destroyed) { stream.destroy(); return; }
            res.writeHead(200, { ...headers, 'Content-Type': 'application/octet-stream', 'Content-Length': String(info.size) });
            stream.on('error', () => res.destroy());
            res.on('close', () => stream.destroy());
            stream.pipe(res);
        } catch {
            if (!res.headersSent && !res.destroyed) res.writeHead(404).end();
            else res.destroy();
        } finally {
            await handle?.close().catch(() => {});
        }
    });
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject); server.listen(0, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${prefix.slice(0, -1)}`;
    return { url, close: () => new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve()); server.closeAllConnections();
    }) };
}
