// An opt-in, local-only original RA2/YR and explicitly versioned mod fixture. Do not write a manifest into
// the player's install, expose its directory listing, or send retail files
// through the development server. Only the ephemeral browser may read them.
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

export type RetailProfile = 'ra2' | 'yr' | 'mo-3.3.6';

// Most YR installations also contain every RA2 archive. Expose only the
// requested retail edition: presence of MD or MO files is not opt-in.
const ra2Required = ['language.mix', 'multi.mix', 'ra2.mix'];
const ra2Optional = ['maps01.mix', 'maps02.mix', 'theme.mix'];
const yrRequired = [...ra2Required, 'langmd.mix', 'multimd.mix', 'ra2md.mix'];
const mo336 = ['expandmo94.mix', 'expandmo95.mix', 'expandmo96.mix', 'expandmo97.mix', 'expandmo99.mix'];
const profiles = {
    ra2: { required: ra2Required, optional: ra2Optional },
    yr: {
        required: yrRequired,
        optional: [...ra2Optional, 'mapsmd03.mix', 'thememd.mix'],
    },
    'mo-3.3.6': {
        required: [...yrRequired, ...mo336],
        optional: ['mapsmd03.mix', 'mapsmo03.mix', 'multimo.mix', 'expandmd01.mix', 'expandmd06.mix'],
    },
} satisfies Record<RetailProfile, { required: string[]; optional: string[] }>;

export async function startRetailSource(root: string, appOrigin: string, profile: RetailProfile = 'ra2', options: { moSkirmish?: boolean; noAudio?: boolean } = {}) {
    if (profile !== 'ra2' && profile !== 'yr' && profile !== 'mo-3.3.6') throw new Error('Retail profile must be exactly ra2, yr or mo-3.3.6.');
    if (options.moSkirmish && profile !== 'mo-3.3.6') throw new Error('MO multiplayer resources require the explicit owned MO profile.');
    const origin = new URL(appOrigin);
    if (!['http:', 'https:'].includes(origin.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
        throw new Error('A local retail source requires a loopback game URL.');
    const { required, optional } = profiles[profile];
    const allowed = new Set([...required, ...optional.filter(name => !options.noAudio || !/^theme.*\.mix$/i.test(name))]);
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
    if (profile === 'mo-3.3.6') {
        // The installer's metadata is checked locally, not added to the manifest.
        const handle = await open(join(root, 'version'), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
        try {
            const stat = await handle.stat();
            if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error('Invalid Mental Omega version manifest.');
            const text = await handle.readFile('utf8');
            const dta = /^\[DTA\][^\S\n]*\n([^\[]*)/im.exec(text)?.[1] ?? '';
            const versions = Array.from(dta.matchAll(/^Version[ \t]*=[ \t]*([^\r\n]+)[ \t]*$/gim), m => m[1].trim());
            if (versions.length !== 1 || versions[0] !== '3.3.6')
                throw new Error('The selected Mental Omega install does not identify itself as 3.3.6.');
        } finally { await handle.close(); }
        // Use only the client's explicit campaign catalog, not arbitrary files under INI/.
        // Reopen the file through the already-confined, verified route below.
        const child = async (parent: string, name: string, directory: boolean) => {
            const matches = (await readdir(parent, { withFileTypes: true })).filter(d => d.name.toLowerCase() === name);
            if (matches.length !== 1 || !(directory ? matches[0].isDirectory() : matches[0].isFile()))
                throw new Error('Missing or ambiguous Mental Omega campaign catalog: INI/BattleClient.ini.');
            return join(parent, matches[0].name);
        };
        const dir = await child(root, 'ini', true), before = await lstat(dir, { bigint: true });
        const path = await child(dir, 'battleclient.ini', false), info = await lstat(path, { bigint: true });
        const after = await lstat(dir, { bigint: true });
        if (!before.isDirectory() || !after.isDirectory() || before.ino !== after.ino || before.dev !== after.dev || !info.isFile())
            throw new Error('Mental Omega campaign catalog changed while checking the installation.');
        files.set('ini/battleclient.ini', { path, dev: info.dev, ino: info.ino, size: info.size });
        if (options.moSkirmish) {
            // Multiplayer is a separate opt-in. Mount only the known catalog
            // and scenario files under the mod's authored MapsMO root, never
            // all of INI, executables, mod plugins, logs or other directories.
            const catalog = await child(dir, 'mentalomegamaps.ini', false);
            const catalogInfo = await lstat(catalog, { bigint: true });
            if (!catalogInfo.isFile() || catalogInfo.size > 16n * 1024n * 1024n)
                throw new Error('Invalid MO multiplayer catalog.');
            files.set('ini/mentalomegamaps.ini', {path:catalog,dev:catalogInfo.dev,ino:catalogInfo.ino,size:catalogInfo.size});
            const mapRoot = await child(root, 'mapsmo', true);
            let count = 0;
            const walk = async (parent: string, prefix: string, depth: number) => {
                if (depth > 6) throw new Error('MO map directory depth exceeded.');
                const prior = await lstat(parent, { bigint: true });
                if (!prior.isDirectory()) throw new Error('MO map directory is no longer a directory.');
                for (const entry of await readdir(parent, {withFileTypes:true})) {
                    if (/[\\:\0]/.test(entry.name) || entry.name === '.' || entry.name === '..') continue;
                    if (++count > 10000) throw new Error('MO map directory entry bound exceeded.');
                    const key = prefix + '/' + entry.name.toLowerCase();
                    const filePath = join(parent,entry.name);
                    if (entry.isDirectory()) await walk(filePath,key,depth+1);
                    else if (entry.isFile() && key.endsWith('.map')) {
                        const f = await lstat(filePath,{bigint:true});
                        if (!f.isFile() || f.size===0n || f.size>64n*1024n*1024n)
                            throw new Error('Invalid owned MO scenario file: '+key);
                        if (files.has(key)) throw new Error('Ambiguous casing for '+key);
                        files.set(key,{path:filePath,dev:f.dev,ino:f.ino,size:f.size});
                    }
                }
                const current = await lstat(parent, {bigint:true});
                if (!current.isDirectory() || current.dev!==prior.dev || current.ino!==prior.ino)
                    throw new Error('MO map directory changed while checking the installation.');
            };
            await walk(mapRoot,'mapsmo',0);
            if (![...files.keys()].some(k=>k.startsWith('mapsmo/'))) throw new Error('No owned MO multiplayer scenarios.');
        }
    }
    const prefix = '/' + randomUUID() + '/';
    const manifest = JSON.stringify({ files: [...files.keys()].sort() });
    const server = createServer(async (req, res) => {
        // No wildcard CORS: visits by unrelated websites and direct requests
        // without the expected page origin do not receive any game bytes.
        if (req.method !== 'GET' || req.headers.origin !== origin.origin || !req.url?.startsWith(prefix)) {
            res.writeHead(403).end(); return;
        }
        let name: string;
        try { name = decodeURIComponent(req.url.slice(prefix.length)); }
        catch { res.writeHead(404).end(); return; }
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
