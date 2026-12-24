# Imported themes: from original files to the jukebox

A mod can supply its own playlist INI and a loose WAV without a preconverted
`music/` folder. No soundtrack is downloaded or bundled. RA2 uses
`theme.ini`, YR uses `thememd.ini`; the Mental Omega profile prefers
`thememo.ini` if present and otherwise falls back to the YR filename.
Place an ordinary mod's WAV at the root of the mod. For example:

```ini
[Themes]
0=MyTrack

[MyTrack]
Name=My track
Sound=mytrack
Normal=yes
```

**Resolution:** The selected mod's mounted `mytrack.wav` overrides the base
copy. Mixed filename case and an explicit `.wav` suffix work. If no WAV is
mounted, the existing local `music/mytrack.mp3` from retail import is still
used. An explicit `.mp3` refers to that cache. Switching installations
clears the old cache handle. Source lookup is local; an INI entry is never a
permission to request media from an external URL.

**Player:** Options → Sound → jukebox can play a selected item before any
match has begun, and Stop cancels a pending load. It uses the same playback
factory and resolver as match music. Missing files or failed starts aren't
reported internally as successful. Playback releases object URLs when it
finishes, is replaced, is stopped, or fails.

## How to reproduce the checks

From `redalert2/`, install the pinned lockfile. Launch a loopback-only Vite
server and run the tests in a second shell on the same computer. Vite 8's
optional development-console forwarding is disabled here because it tries
to use the intercepted HMR socket in automated browsers; page errors and
external requests still fail the playback gate.

```sh
bun install --frozen-lockfile
RA2_HTTP=1 node --input-type=module -e 'import {createServer} from "vite"; const s=await createServer({server:{host:"127.0.0.1",port:4469,strictPort:true,forwardConsole:false}}); await s.listen(); s.printUrls()'
```

```sh
export RA2_PLAYTEST_URL=http://127.0.0.1:4469
# Set RA2_CHROMIUM to a local Chromium binary, or install Playwright's Chromium.
RA2_IMPORT_MEDIA_ONLY=1 bun scripts/qualify-owned-art-import.ts
bun scripts/qualify-theme-playback.ts
bun test
bun run typecheck:entry
bun run build
```

- The original folder and real 7-Zip WASM routes compare the imported
  mixed-case WAV and all three theme INIs byte-for-byte against the authored
  source, along with the existing original-file controls.
- The real jukebox runs from OPFS, a fresh page on each mount. Click Play
  and Stop, confirm a local blob URL, elapsed time and decoded duration.
  Digital silence of two different lengths distinguishes base (0.5 seconds)
  from overlay (1 second); removing the overlay restores the base. There is
  no `music/` directory. The test doesn't generate audible content.
- The unit suite also checks WAV versus converted-MP3 priority, explicit
  extensions, missing playlists, retrying a failed start, cancelling a pending
  source, and the optional MO alias without changing plain YR.

**Limits:** These fixtures qualify the import and playback routes, not
sound quality, actual commercial recordings, every audio codec/container,
large custom theme MIX extraction, all of Mental Omega/Reborn, stock-client
interoperability or Apple Silicon audio. The existing retail MIX converter
still recognizes specific source archives; this is not a generic packed
soundtrack decoder.
