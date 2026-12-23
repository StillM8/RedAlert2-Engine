// An opt-in, local-only RA2 skirmish fixture. Do not write a manifest into
// the player's install, expose its directory listing, or send retail files
// through the development server. Only the ephemeral browser may read them.
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const required = ['language.mix', 'multi.mix', 'ra2.mix'];
const allowed = new Set([...required, 'maps01.mix', 'maps02.mix', 'theme.mix']);
export async function startRetailSource(root: string, appOrigin: string) {
    const origin = new URL(appOrigin);
    if (!['http:', 'https:'].includes(origin.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
        throw new Error('A local retail source requires a loopback game URL.');
    const files = new Map<string, { path: string; size: number }>();
    for (const entry of await readdir(root, { withFileTypes: true })) {
        const name = entry.name.toLowerCase();
        if (!entry.isFile() || !allowed.has(name)) continue;
        if (files.has(name)) throw new Error(`Ambiguous casing for ${name}.`);
        const path = join(root, entry.name);
        files.set(name, { path, size: (await stat(path)).size });
    }
    for (const name of required) if (!files.has(name)) throw new Error(`Missing required vanilla archive: ${name}.`);
    const prefix = '/' + randomUUID() + '/';
    const manifest = JSON.stringify({ files: [...files.keys()] });
    const server = createServer((req, res) => {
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
        res.writeHead(200, { ...headers, 'Content-Type': 'application/octet-stream', 'Content-Length': file.size });
        const stream = createReadStream(file.path);
        stream.on('error', () => res.destroy());
        res.on('close', () => stream.destroy());
        stream.pipe(res);
    });
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject); server.listen(0, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${prefix.slice(0, -1)}`;
    return { url, close: () => new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve()); server.closeAllConnections();
    }) };
}
