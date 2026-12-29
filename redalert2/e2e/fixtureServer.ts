import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

type ManifestEntry = { kind: 'file' } | { kind: 'directory'; entries: Record<string, ManifestEntry> };

/** Only regular files in the selected tree; even in-tree symlinks are not exposed. */
export function buildE2eAssetManifest(directory: string): Record<string, ManifestEntry> {
    const entries: Record<string, ManifestEntry> = Object.create(null);
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) entries[entry.name] = {
            kind: 'directory',
            entries: buildE2eAssetManifest(path.join(directory, entry.name)),
        };
        else if (entry.isFile()) entries[entry.name] = { kind: 'file' };
    }
    return entries;
}

export function resolveFixtureFile(assetRoot: string, encodedPath: string): string | undefined {
    // Decode once and reject traversal/backslashes, empty segments and symlinks,
    // including intermediate directories. Check realpath against selected root.
    let relative: string;
    try { relative = decodeURIComponent(encodedPath); }
    catch { return undefined; }
    if (relative.startsWith('/')) relative = relative.slice(1);
    const segments = relative.split('/');
    if (segments.some(s => !s || s === '.' || s === '..' || /[\\\0]/.test(s))) return undefined;
    try {
        const root = fs.realpathSync(assetRoot);
        let candidate = root;
        for (const segment of segments) {
            candidate = path.join(candidate, segment);
            if (fs.lstatSync(candidate).isSymbolicLink()) return undefined;
        }
        const real = fs.realpathSync(candidate);
        if (!real.startsWith(root.endsWith(path.sep) ? root : root + path.sep) || !fs.statSync(real).isFile()) return undefined;
        return real;
    }
    catch { return undefined; }
}

export function serveE2eAssets(): Plugin {
    return {
        name: 'serve-e2e-assets',
        apply: 'serve',
        configureServer(server) {
            const configuredRoot = process.env.RA2_E2E_ASSETS?.trim();
            if (!configuredRoot) return;
            // Fail closed if the explicit fixture server is ever launched on a
            // public/listening-all-interfaces host. Playwright uses 127.0.0.1.
            if (server.config.server.host !== '127.0.0.1') {
                throw new Error('RA2_E2E_ASSETS requires Vite --host 127.0.0.1');
            }
            const assetRoot = fs.realpathSync(path.resolve(configuredRoot));
            if (!fs.statSync(assetRoot).isDirectory()) throw new Error('RA2_E2E_ASSETS must be a directory');
            const manifest = { version: 1, rootName: path.basename(assetRoot), entries: buildE2eAssetManifest(assetRoot) };
            server.middlewares.use('/__e2e_assets__', (req, res, next) => {
                // The picker is same-origin; block cross-site and non-loopback
                // requests. Do not follow redirects or allow write methods.
                if (req.socket.remoteAddress !== '127.0.0.1' ||
                    !/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host ?? '') ||
                    req.headers['sec-fetch-site'] === 'cross-site' ||
                    req.headers.origin && !/^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(req.headers.origin) ||
                    req.method !== 'GET') {
                    res.statusCode = 403;
                    res.end('Fixture is limited to same-origin local tests');
                    return;
                }
                res.setHeader('Cache-Control', 'no-store');
                res.setHeader('X-Content-Type-Options', 'nosniff');
                const encoded = (req.url ?? '/').split('?')[0];
                if (encoded === '/__manifest.json') {
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify(manifest));
                    return;
                }
                const real = resolveFixtureFile(assetRoot, encoded);
                if (!real) {
                    res.statusCode = 404;
                    res.end('Fixture file not found');
                    return;
                }
                res.setHeader('Content-Type', 'application/octet-stream');
                try {
                    const fd = fs.openSync(real, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
                    const stream = fs.createReadStream(real, { fd, autoClose: true });
                    stream.on('error', next);
                    stream.pipe(res);
                } catch {
                    res.statusCode = 404;
                    res.end('Fixture file not found');
                }
            });
        },
    };
}
