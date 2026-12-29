# Local browser prototype package

Run the prototype entirely from a private local browser server. This is a
nonpublishing engine-only ZIP, not a new version tag, native installer or a
bundled copy of a game. Each player supplies their own lawful, matching game
files. Use a modern Chromium-based desktop browser for the prototype.

## Build the exact checked-out revision

Use a clean source checkout and the existing locked project dependencies
(`cd redalert2 && bun install --frozen-lockfile` if explicitly preparing a new
development checkout). The packaging command itself never installs software:

```sh
python3 scripts/package-prototype.py --output /tmp/OpenRTS-Prototype.zip
```

The integrated private-LAN relay and its protocol must exist in the source for
this default multiplayer package. Before they are integrated, add explicit
`--offline-only` to produce a staging package for launcher/engine onboarding
tests, not a multiplayer release. Use a new output path for each build.

The builder rejects tracked source modifications, unknown files in the Vite
public directory, suspicious game-data/media paths, and unexpected production
output. It builds from the selected commit, includes the corresponding source
archive/license/notices/launcher, records the exact source SHA and hashes all
package files. A successful staging audit is not full asset-rights clearance;
the owner must review before public distribution. No proprietary game files
are copied, requested or included by this packaging script.

## Run without a development environment

Extract the entire ZIP. Run `Start-Prototype.cmd` on Windows or
`sh Start-Prototype.sh` on Linux/macOS. The standalone static launcher requires
an already installed Node.js 18+ or Bun runtime. There is no automatic runtime
download, package installation, public service, or native-device installer.
The LAN host needs Bun (the engine's pinned version is 1.3.10) for the relay.

The stable loopback origin is `http://127.0.0.1:4000/` with secure-context and
cross-origin isolation headers. Use the same URL and browser profile between
sessions to preserve origin-private data. If the port is already occupied,
the launcher fails instead of silently assigning another storage origin.
Alternative ports are explicit and must match any relay allowlist.

Every player uses the normal engine Select folder…/Mods content paths. The
local static launcher never serves the user's installation to other devices.
Follow the exact packaged README for the explicit private-LAN host relay
command. The relay compares its adjacent PROTOTYPE.json source SHA with every
client's compiled identity; missing, old or mismatched builds are rejected before
room admission. This is an accidental mismatch guard, not remote attestation. Relay traffic is for a trusted private network, not a public server.
The installed Android/iOS/native desktop shells and stock clients are not
claimed by this prototype's local browser acceptance.

## Two-device rehearsal (Jan 1)

1. Both players extract the **same exact ZIP** and compare the supplied SHA-256.
   Windows PowerShell: `Get-FileHash -Path your.zip -Algorithm SHA256`, macOS:
   `shasum -a 256 your.zip`, Linux: `sha256sum your.zip`.
2. Install Bun 1.3.10 or Node 18+ if needed (Bun required for host relay).
   Run the packaged launcher on each computer. Open each computer's own
   `http://127.0.0.1:4000/` in a normal Chromium desktop profile. Keep the
   terminal open. When upgrading, stop the old server first; compare the
   exact printed source commit, not the shared beta version label.
3. Locally import each player's own complete game folder via **Select
   folder...**. The root must have `ra2.mix`, `language.mix`, `multi.mix`;
   YR additionally needs `ra2md.mix`, `langmd.mix`, `multimd.mix` and the
   remaining installed content. For MO use an already-patched YR+MO folder.
   After that complete folder finishes importing, the first Home may still
   show stock RA2 because startup profile selection preceded import. Close
   the browser session, stop the launcher with Ctrl+C, and restart the same
   launcher at the same URL (hostname and port) in the same browser profile;
   automatic detection can select the installed Mental Omega profile from
   persisted data. Do not clear site data or select the folder again merely
   because the first Home remained stock. Check the installed profile before
   playing. The exact original folder acceptance below observed this route;
   it does not guarantee complete MO gameplay or every installation.
   Alternatively, after importing YR, use **Mods → Import...** with one complete
   local mod archive, then select that installed row and **Load**. The browser
   picker is single-file, not a multi-archive base/patch importer; use the
   owner's own complete patched data, never publicly distribute it. Choose
   matching installed profile/mod on both machines. Wait for all imports and
   test a local skirmish on each before LAN.
4. Find the host's active private IPv4 address (Windows `ipconfig`, Linux
   `ip -4 addr`, macOS Network settings). Both computers should be on the
   same trusted non-isolated Wi-Fi/Ethernet LAN. In a second terminal in the
   host's extracted package folder run `bun lan-relay.ts --listen 192.168.1.2
   --port 4001`, replacing the example with the actual host IPv4. Keep it
   open; the guest does not start a relay. Allow the host private-network
   firewall/browser local-network permission if prompted, without disabling
   firewall or security settings. Do not port-forward or expose these codes.
5. Host: **LAN → Create Room → choose map → Local Relay**, paste host code,
   **Connect Local Relay**. Guest: **LAN → Local Relay**, paste only the guest
   code, **Connect Local Relay** after host connects. Both use their own local
   engine URL; guest never opens the host's IP as a game webpage. Choose
   distinct names/teams, confirm map synchronization/readiness, then host
   **Start Game**. Try movement and ordinary paid production from both sides.
6. If refusing connection, check host address/port, own local browser origin,
   private firewall, Wi-Fi client isolation and exact matching ZIP/content.
   Do not bypass build/map/content checks. Stop relay with Ctrl+C and restart
   for a new match. On one machine use `127.0.0.1` relay address and two
   independent normal browser profiles, not two tabs sharing one profile.

The already delivered `ef8f25e` tester ZIP is a fallback only when both players
use that exact older ZIP and its own relay scripts. Its old relay predates the
exact-build handshake; do not mix older and updated packages. This is a desktop
prototype rehearsal. Real physical two-device LAN, native shells, stock client
interoperability and complete stock/mod gameplay parity are not established by
these instructions. The named-content browser checks use a private owner-provided
combined content source; they do not establish a complete interactive MO archive
import or a physical-device install.

## Verify

```sh
python3 -m unittest discover -s scripts/tests -p test_prototype_launcher.py -v
# Extract the ZIP to an isolated folder first.
cd redalert2
RA2_PROTOTYPE_DIR=/path/to/extracted/package RA2_CHROMIUM=/path/to/chromium \
  node scripts/qualify-prototype-launcher.ts
```

Run the browser verifier with Node 24 (native TypeScript support); the launcher
itself still supports Node 18+ and Bun. Bun's Playwright persistent-profile
shutdown may time out even when the same verifier completes under Node 24.

The browser gate starts the actual packaged launcher, uses a mobile-independent
desktop browser, validates secure context/cross-origin isolation and the
ordinary setup chooser with an intentionally incomplete authored folder, then
restarts server and persistent browser profile to verify stable origin-private
storage. No retail installation, real AI match, physical LAN, Windows/mac
native execution or full mod compatibility is established by this check.

### Actual owned stock operator acceptance, exact delivered portable package

A separate opt-in browser qualification now exercises the actual packaged
launcher and its production application, not a Vite server, served-archive
shortcut, or direct VFS injection. It requires a lawful local stock RA2 source,
the extracted **identical** engine-only ZIP, Node 24 for the browser driver,
and the existing Bun runtime for the source MIX parser. Nothing is downloaded.

```sh
# With the engine-only package extracted and its published checksum verified:
cd redalert2
RA2_PROTOTYPE_DIR=/path/to/extracted/package \
RA2_EXPECTED_PROTOTYPE_SHA=e23ae0ef5d381b55717b47aa35aef1623e8c8a80 \
RA2_OWNED_STOCK_DIR=/path/to/your/owned/RA2 \
RA2_CHROMIUM=/path/to/chromium \
node scripts/qualify-prototype-owned-stock.ts
```

The test makes a private disposable folder containing only the unmodified
owned `language.mix`, `multi.mix`, `ra2.mix`, `maps01.mix`, and `maps02.mix`.
It excludes unrelated/YR files, standalone soundtrack/media, native binaries,
and native launch configuration. It uses the real **Select folder...** button
and ordinary browser directory-input fallback (`webkitdirectory`) to select
that folder. This is the standard browser input route, not a successful test
of every platform-native folder picker. No owner content is sent to the
static launcher or exported to a deliverable. The persistent browser profile
and staged folder are private and removed on completion.

**Observed 29 December 2026:** exact delivered source `e23ae0e`, 273 packaged
checksum entries verified before and after, actual portable `serve.mjs` and
production bundle unmodified. Node 24/headless desktop Chromium completed
with exit code 0:

- Actual folder import completed, the normal retail MIX integrity checks
  passed, and the production Home was displayed. All five exact archive
  lengths were present in private OPFS, including the 281,888,480-byte
  original `ra2.mix`. The real `mp21s2.map` member in persisted `multi.mix`
  was 181,287 bytes and matched the SHA-256 of the same original member
  in the owner's source. The full fingerprint and raw files remain private.
- Closed the actual persistent browser and launcher, then restarted them
  at the same loopback origin and browser profile. The production Home
  returned without a second folder picker, retail integrity passed again,
  and all five persisted archive lengths and exact original map-member
  identity matched the first successful import.
- The actual installed Standard map catalog offered `mp21s2.map`. The
  ordinary production lobby selected it with the exact corresponding
  CRC/byte length, Americans vs Russian AI, 10,000 credits and MCV-only
  start. The live stock RA2 profile/engine, world and country matched,
  with 400 initial observed world objects and the owned `AMCV` HP 1000.
- Actual ordinary local Select+Move record tick 160, original MCV from
  (67,81) to (65,79); reached destination tick 293, HP still 1000.
  Exact ordinary Select+DeploySelected record tick 293, the same actor
  morphed through the actual ObjectMorph event at tick 313 into the
  live `GACNST` construction yard, HP 1000, BuildingType factory.
  These are ordinary recorded production game actions, not injected state.
- Both browser instances were isolated secure loopback sessions, with no
  attempted off-origin requests, WebSockets, uncaught page errors or
  unexpected dialogs. Test-only pre-init instance/source and browser API
  seams suppressed actual music/audio playback, and the original nested
  RA2 menu Bink file that the normal importer stored privately was blocked
  at playback read before decoding; no soundtrack files were accessed by
  the music player, no media was decoded/played, and no private media was
  exported. The packaged application and required original archives were
  not altered for these presentation-only test seams.

This qualifies the exact delivered desktop browser operator path for the
selected actual stock RA2 installation subset, cold content persistence,
original named match admission, ordinary MCV movement/deployment. It does not
qualify a full AI match/outcome, original soundtrack, all maps or content
configurations, full CnCNet folder/stock-client interoperability, actual
physical separate-device LAN, installed mobile/native shells, or standalone
YR interactive import. The separate combined MO import evidence follows.
The delivered manifest remains unchanged; this is narrower than full retail
gameplay qualification.

### Combined Mental Omega 3.3.6 operator qualification

For an already-patched owner-provided combined YR+MO root, the normal
Select folder path is the intended path, not a sequence of unrelated mod
archive imports. The exact delivered source detects MO archive signatures in
the selected folder, imports root MIX files, and copies its profile-specific
`INI/BattleClient.ini`, `INI/MentalOmegaMaps.ini`, and loose `MapsMO` map
paths into private storage. The initial application profile is resolved
**before** the first import; its first Home can therefore still be stock.
Close/reopen the same local launcher URL/browser profile to re-resolve the
installed built-in Mental Omega profile, or use the actual installed/ready
Mental Omega row in Mods and its normal Load control. The observed run below
used the cold automatic selection route, not the alternate Mods control.

A separate opt-in operator verifier uses the same actual
unmodified engine-only ZIP and ordinary directory-input UI. It independently
checks the owner source's actual MO 3.3.6 version marker (the legacy base
importer does not copy that marker), eleven original RA2/YR/MO MIX files, two
catalog INIs and four available Standard map files. No theme/archive music,
standalone audio/video, stale native launch configuration or native executable
is staged; an original nested menu-media asset that the required unmodified
MIX importer stores privately is never decoded or played. No private data is
bundled or exported.

```sh
cd redalert2
RA2_PROTOTYPE_DIR=/path/to/extracted/package \
RA2_EXPECTED_PROTOTYPE_SHA=e23ae0ef5d381b55717b47aa35aef1623e8c8a80 \
RA2_OWNED_MO_DIR=/path/to/your/owned/combined/MentalOmega-3.3.6 \
RA2_CHROMIUM=/path/to/chromium \
node scripts/qualify-prototype-owned-mo.ts
```

This bounded diagnostic requires substantial private disk and at least 5 GiB
available memory before launch, and aborts rather than claiming success if
available memory stays below 1,024 MiB for three consecutive one-second checks.

**Observed 29 December 2026:** exact delivered source `e23ae0e`, all 273
packaged checksum entries matched before and after. Unmodified actual
portable `serve.mjs` and production bundle, Node 24/headless desktop
Chromium, exit code 0:

- The normal Select folder button and ordinary `webkitdirectory` fallback
  accepted the privately staged combined root: seventeen original data
  files, 1,856,916,215 bytes. Normal MIX integrity checks passed, and the
  initial production Home correctly remained `builtin:ra2` because startup
  profile selection had preceded import. All eleven original archive lengths
  and six loose catalog/map lengths and hashes were independently verified
  from private OPFS; the original Burning Streets map was 112,554 bytes.
  Full private file fingerprints and contents are not in the deliverable.
- Closed the actual persistent browser and launcher; reopened the same
  loopback origin and browser profile. Normal MIX integrity passed again.
  The actual production Home now automatically selected
  `builtin:mental-omega` without another import or manual Mods selection.
  All seventeen persisted file lengths and six loose file hashes matched
  again. The source version marker was independently verified as 3.3.6;
  it was not falsely injected into private storage.
- The installed Standard catalog offered `mapsmo/standard/burningstreets.map`
  with two slots. The actual lobby used the exact original map CRC/length,
  Guild2 (Foehn) versus Pacific AI, 10,000 credits, MCV-only start. The actual
  world loaded mental-omega profile/engine 4, with 2,077 observed objects and
  owned `FMCV` HP 2000. The runtime loaded the real `KNIGHT` rule from
  `expandmo99.mix`: cost 450, HP 270, `KnightGun`/`UCKnightGun`, prerequisite
  `FABARR`; the unit was correctly locked before its prerequisite.
- An exact recorded ordinary Move at tick 65 took the real `FMCV` from
  (38,86) to (36,84); actual arrival tick 185, HP still 2000. Exact ordinary
  DeploySelected at tick 215, same actor's actual ObjectMorph tick 235 into
  `FACNST` construction yard, HP 2500, BuildingType factory. Tick 301 the
  real `FATRAP` and `FABARR` offers were present, and `KNIGHT` remained locked.
  These results came from ordinary production game actions, not injected
  game state.
- Zero attempted off-origin requests or WebSockets, uncaught page errors,
  unexpected dialogs, or music source lookups/file reads. Test-only pre-init
  audio/music playback suppression and blocking the nested Bink playback
  read before decode kept both browser sessions silent; no Bink decoder
  requests, media decoding/playback or raw content export. The packaged
  application and required original data files were unchanged. No memory
  or disk guard aborted the run. Private staging and temporary browser
  profile were removed on completion.

This qualifies the normal combined-folder desktop browser operator route
for the selected exact owner installation subset: import, cold persistence
and automatic MO selection, original named match entry, ordinary Foehn MCV
movement/deployment and authentic opening production rules. The separate
[already-passed named MO gameplay qualification](MO_UNIT_QUALIFICATION.md)
used a private owned-content source and demonstrated actual paid Knightframe
production and damage. It was not a production folder-import test; the
operator run above did not repeat the paid Knightframe combat gate. Neither
qualifies every original map, mod configuration, entire campaign, AI match
outcome, original soundtrack, physical separate-device LAN, stock-client
CnCNet interoperability, or installed native/mobile gameplay. The original
engine-only manifest remains unchanged, and no owner data is distributed.
