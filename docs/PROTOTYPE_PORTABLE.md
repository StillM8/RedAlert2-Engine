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
   remaining installed content. For MO use an already-patched YR+MO folder,
   or after importing YR use **Mods → Import...** with one complete local
   mod archive, then select that installed row and **Load**. The browser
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
