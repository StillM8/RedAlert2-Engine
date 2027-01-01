#!/usr/bin/env node
// Engine-only local browser launcher. Node 18+ or Bun; no npm dependencies.
// Serve only the web bundle beside this script, never a personal game folder.
import http from 'node:http';
import fs from 'node:fs';
import { lstat, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4000;
const DEFAULT_RELAY_PORT = 4001;
const MAX_RELAY_STARTUP_OUTPUT = 16 * 1024;
const RELAY_READY_PREFIX = 'LAN_RELAY_READY=';
const HELP = `Open RTS Engine prototype (Node 18+ or Bun, no packages required)
Usage: node serve.mjs [--port 4000] [--no-open]
       bun serve.mjs [--port 4000] [--no-open]
       bun serve.mjs --lan-host <private IPv4> [--relay-port 4001]
                     [--lan-origin http://127.0.0.1:4002] [--port 4000] [--no-open]

Runs the engine web server only on this device. The opt-in LAN host also runs
the existing Bun relay on the explicit private IPv4 (127.0.0.1 for one-machine
testing only); Bun is required for that option. No installs or firewall changes.
The relay is plaintext: use only a trusted private LAN. Never port-forward it.
Use the printed URL for your game files.
Changing the port or hostname changes the browser storage (imports and saves).
Use --port 0 only for a temporary testing session; other ports must be 1024–65535. Ctrl+C stops the launcher.`;

function isRelayAddress(address) {
    if (!/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(address ?? '')) return false;
    const [a, b, c, d] = address.split('.').map(Number);
    if ([a, b, c, d].some(n => n > 255) || d === 0 || d === 255) return false;
    return address === HOST || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function isLauncherOrigin(origin) {
    // Only canonical explicit localhost origins a portable launcher can use.
    // The relay independently applies its existing exact Origin validation.
    const m = /^http:\/\/(?:localhost|127\.0\.0\.1):([1-9]\d{3,4})$/.exec(origin ?? '');
    return !!m && Number(m[1]) >= 1024 && Number(m[1]) <= 65535;
}

function options(args) {
    let port = DEFAULT_PORT, open = true, lanHost, relayPort = DEFAULT_RELAY_PORT, relayPortGiven = false;
    const lanOrigins = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--help' || args[i] === '-h') return { help: true };
        if (args[i] === '--no-open') open = false;
        else if (args[i] === '--port') {
            const value = args[++i];
            if (!value || !/^\d+$/.test(value) || Number(value) > 65535 || (Number(value) !== 0 && Number(value) < 1024)) throw new Error('Use --port 0 for a temporary session, or a port from 1024 to 65535.');
            port = Number(value);
        } else if (args[i] === '--lan-host') {
            const value = args[++i];
            if (lanHost !== undefined || !isRelayAddress(value)) throw new Error('Choose one explicit private LAN IPv4 with --lan-host (127.0.0.1 for one-machine testing only).');
            lanHost = value;
        } else if (args[i] === '--relay-port') {
            const value = args[++i];
            if (relayPortGiven || !/^[1-9]\d{3,4}$/.test(value ?? '') || Number(value) < 1024 || Number(value) > 65535) throw new Error('Use one relay port from 1024 to 65535.');
            relayPortGiven = true;
            relayPort = Number(value);
        } else if (args[i] === '--lan-origin') {
            const value = args[++i];
            if (!isLauncherOrigin(value)) throw new Error('Additional LAN Origins must be exact http://localhost:PORT or http://127.0.0.1:PORT (port 1024–65535).');
            lanOrigins.push(value);
        } else throw new Error(`Unknown launcher option: ${args[i]}`);
    }
    if (!lanHost && (relayPortGiven || lanOrigins.length)) throw new Error('--relay-port and --lan-origin require an explicit --lan-host.');
    return { port, open, lanHost, relayPort, lanOrigins };
}

const mime = Object.freeze({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.ini': 'text/plain; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.wasm': 'application/wasm',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
});

const responseHeaders = Object.freeze({
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
});

function inside(root, target) {
    const relative = path.relative(root, target);
    return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function requestedFile(raw) {
    // Inspect the original path rather than allowing URL parsing to collapse
    // encoded dot segments. Neither userinfo, absolute request targets,
    // backslashes nor Windows alternate stream/drive paths are accepted.
    const requestPath = raw.split('?', 1)[0];
    if (!requestPath.startsWith('/') || requestPath.startsWith('//')) return undefined;
    let decoded;
    try { decoded = decodeURIComponent(requestPath); } catch { return undefined; }
    if (decoded === '/') return ['index.html'];
    if (decoded.includes('\\') || decoded.includes('\0') || decoded.includes(':')) return undefined;
    const parts = decoded.slice(1).split('/');
    if (parts.some(part => !part || part === '.' || part === '..' || /[\u0000-\u001f\u007f]/.test(part))) return undefined;
    return parts;
}

function reply(res, status, message, head = false) {
    res.writeHead(status, { ...responseHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(head ? undefined : message + '\n');
}

function openBrowser(url) {
    const command = process.platform === 'win32' ? 'rundll32.exe'
        : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url];
    try {
        const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
        child.on('error', () => console.log('Could not open a browser automatically. Use the printed URL.'));
        child.unref();
    } catch {
        console.log('Could not open a browser automatically. Use the printed URL.');
    }
}

async function main() {
    if (!process.versions.bun && Number(process.versions.node.split('.')[0]) < 18) {
        throw new Error('Node.js 18 or newer is required, or use Bun.');
    }
    const opts = options(process.argv.slice(2));
    if (opts.help) { console.log(HELP); return; }
    // Resolving from the launcher location, not the working directory, lets
    // players extract it anywhere and run the script from another folder.
    const packageRoot = await realpath(path.dirname(fileURLToPath(import.meta.url)));
    let manifest;
    try { manifest = JSON.parse(await readFile(path.join(packageRoot, 'PROTOTYPE.json'), 'utf8')); }
    catch { throw new Error('Missing or invalid PROTOTYPE.json. Extract the entire prototype ZIP.'); }
    if (manifest?.schema !== 1 || manifest.engine_only !== true || typeof manifest.source_sha !== 'string' ||
        !/^[0-9a-f]{40}$/.test(manifest.source_sha) || typeof manifest.version !== 'string' ||
        !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version) || typeof manifest.lan_relay_included !== 'boolean') {
        throw new Error('Invalid prototype manifest. Re-extract the entire prototype ZIP.');
    }
    if (opts.lanHost) {
        if (!manifest.lan_relay_included) throw new Error('This offline-only prototype does not include the LAN relay.');
        for (const name of ['lan-relay.ts', 'lan-relay-protocol.ts']) {
            const info = await lstat(path.join(packageRoot, name)).catch(() => undefined);
            if (!info?.isFile() || info.isSymbolicLink()) throw new Error('The packaged LAN relay scripts are missing or invalid. Extract the entire prototype ZIP.');
        }
    }
    const bundle = path.join(packageRoot, 'web');
    const bundleInfo = await lstat(bundle).catch(() => { throw new Error('The packaged web folder is missing. Extract the entire prototype ZIP.'); });
    if (!bundleInfo.isDirectory() || bundleInfo.isSymbolicLink()) throw new Error('The packaged web folder must be a real directory.');
    const root = await realpath(bundle);
    if (path.relative(bundle, root) !== '') throw new Error('The packaged web folder must not redirect outside the package.');
    const index = await realpath(path.join(root, 'index.html'));
    if (!inside(root, index) || !(await stat(index)).isFile()) throw new Error('The packaged index.html is missing or invalid.');

    let livePort = opts.port;
    const server = http.createServer(async (req, res) => {
        const head = req.method === 'HEAD';
        // Reject DNS-rebinding style requests that reach loopback with a
        // non-local Host. No CORS header is used for this local bundle.
        if (req.headers.host !== `${HOST}:${livePort}` && req.headers.host !== `localhost:${livePort}`) {
            reply(res, 403, 'This launcher accepts only its loopback origin.', head); return;
        }
        if (req.method !== 'GET' && !head) {
            res.setHeader('Allow', 'GET, HEAD');
            reply(res, 405, 'Method not supported.'); return;
        }
        const parts = requestedFile(req.url ?? '');
        if (!parts) { reply(res, 400, 'Invalid asset path.', head); return; }
        const file = path.resolve(root, ...parts);
        if (!inside(root, file)) { reply(res, 403, 'Invalid asset path.', head); return; }
        try {
            const actual = await realpath(file);
            // Symlinks or junctions to locations outside the engine bundle
            // must never expose a user's unrelated files.
            if (!inside(root, actual)) { reply(res, 403, 'Invalid asset path.', head); return; }
            const info = await stat(actual);
            if (!info.isFile()) { reply(res, 404, 'Asset not found.', head); return; }
            res.writeHead(200, { ...responseHeaders,
                'Content-Type': mime[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
                'Content-Length': String(info.size),
            });
            if (head) { res.end(); return; }
            const stream = fs.createReadStream(actual);
            stream.on('error', () => res.destroy());
            res.on('close', () => stream.destroy());
            stream.pipe(res);
        } catch (error) {
            if (res.headersSent) res.destroy();
            else reply(res, error?.code === 'EACCES' ? 403 : 404, 'Asset not available.', head);
        }
    });
    let relayChild, startupTimer, relayReady = false, shuttingDown = false;
    let killTimer;
    // Stop only the child we spawned. Never search for processes by port/name
    // or close anything that might belong to another launcher.
    function shutdown(status) {
        if (shuttingDown) return;
        shuttingDown = true;
        process.exitCode = status;
        clearTimeout(startupTimer);
        server.close();
        server.closeAllConnections?.();
        if (relayChild && relayChild.exitCode === null && relayChild.signalCode === null) {
            relayChild.kill('SIGTERM');
            // A child which does not honour normal termination must not keep
            // an explicitly stopped host alive. The timer is only for ours.
            killTimer = setTimeout(() => relayChild.kill('SIGKILL'), 3000);
            relayChild.once('close', () => clearTimeout(killTimer));
        }
    }

    function announce(hostStartupOutput = '') {
        const url = `http://${HOST}:${livePort}/`;
        console.log(`PROTOTYPE_URL=${url}`);
        console.log(`Prototype ${manifest.version} — source ${manifest.source_sha}`);
        console.log(`Open RTS Engine: open ${url} in your browser. Keep this terminal open; Ctrl+C stops it.`);
        if (opts.port !== DEFAULT_PORT) {
            console.log(opts.lanHost
                ? 'Nondefault port: keep the same URL for future saves/imports; this exact local Origin is allowed by the host relay.'
                : 'Nondefault port: keep the same URL for future saves/imports and use the matching relay origin.');
        }
        if (hostStartupOutput) process.stdout.write(hostStartupOutput);
        if (opts.open) openBrowser(url);
    }

    function startOwnedRelay() {
        const origin = `http://${HOST}:${livePort}`;
        const allowed = [...new Set([origin, ...opts.lanOrigins])];
        const args = [path.join(packageRoot, 'lan-relay.ts'), '--listen', opts.lanHost,
            '--port', String(opts.relayPort), ...allowed.flatMap(o => ['--origin', o])];
        // This is the same relay distributed in the package, not a shell
        // command, development override, or another process on that port.
        // Node launchers may use a user-installed Bun executable; no downloads.
        const runtime = process.versions.bun ? process.execPath : 'bun';
        relayChild = spawn(runtime, args, { cwd: packageRoot, stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
        let startup = '';
        function fail(message) {
            if (shuttingDown) return;
            console.error(message);
            shutdown(1);
        }
        startupTimer = setTimeout(() => fail('The local LAN relay did not report verified startup. No host was started.'), 12000);
        relayChild.once('error', error => {
            fail(error.code === 'ENOENT'
                ? 'Bun is required for --lan-host. Install Bun yourself, or start the normal launcher without --lan-host. No software was downloaded.'
                : `Could not start the packaged LAN relay: ${error.message}`);
        });
        relayChild.once('exit', (code, signal) => {
            if (shuttingDown) return;
            if (relayReady && (code === 0 || signal === 'SIGINT' || signal === 'SIGTERM')) {
                console.log('The local LAN relay stopped; closing its launcher.');
                shutdown(0);
                return;
            }
            fail(relayReady
                ? `The local LAN relay stopped (${signal ?? code ?? 'unknown'}); closing its launcher.`
                : 'The packaged LAN relay could not start. Check the explicit address, relay port, and package files.');
        });
        relayChild.stdout.setEncoding('utf8');
        relayChild.stdout.on('data', chunk => {
            if (shuttingDown) return;
            if (relayReady) { process.stdout.write(chunk); return; }
            startup += chunk;
            if (Buffer.byteLength(startup, 'utf8') > MAX_RELAY_STARTUP_OUTPUT) {
                fail('The packaged LAN relay did not report a bounded startup.'); return;
            }
            const line = startup.split('\n').slice(0, -1).find(s => s.startsWith(RELAY_READY_PREFIX));
            if (!line) return;
            let ready;
            try { ready = JSON.parse(line.slice(RELAY_READY_PREFIX.length)); } catch { /* fail closed below */ }
            if (!ready || ready.buildId !== `portable:${manifest.source_sha}` ||
                ready.listen !== opts.lanHost || ready.port !== opts.relayPort) {
                fail('The packaged LAN relay reported an unexpected startup identity.'); return;
            }
            relayReady = true;
            clearTimeout(startupTimer);
            // The existing host/guest invitation codes are printed locally to
            // this terminal only after exact bind/build validation. They are
            // never parsed into URLs, persisted, or served by the web launcher.
            announce(startup);
            startup = '';
        });
    }

    server.once('error', error => {
        if (error.code === 'EADDRINUSE') {
            console.error(`Port ${opts.port} is already in use. Close the other server and retry to retain your browser imports/saves, or choose --port NUMBER (a separate browser storage origin; relay origin must match).`);
        } else console.error(`Could not start the local launcher: ${error.message}`);
        shutdown(1);
    });
    process.once('SIGINT', () => shutdown(0));
    process.once('SIGTERM', () => shutdown(0));
    server.listen({ host: HOST, port: opts.port, exclusive: true }, () => {
        // A stop received while binding must not start a new child afterward.
        if (shuttingDown) return;
        livePort = server.address().port;
        if (opts.lanHost) startOwnedRelay();
        else announce();
    });
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
