# Local multiplayer via a private LAN relay (desktop prototype)

The original QR / WebRTC invitation route is still available. It uses its existing
public STUN configuration and depends on browser/device ICE support; it is not
the no-public-service path described here. The **Local Relay** option uses a real
WebSocket connection to a relay process that a player explicitly runs on the
same trusted LAN. It does not contact public signaling, STUN, TURN, discovery,
or matchmaking services. No retail game files are part of the relay or its test.

## Play

1. Both players need the **same engine build and compatible game content** on
   their own desktop. Import your legally owned game installation in your own
   local browser. Use the same updated portable localhost prototype ZIP; the
   relay checks the compiled exact source commit against its package manifest
   before admitting either host or guest. A separately opted-in source QA
   checkout with dependencies already installed uses a development identity
   (not a proof of the exact compiled package):

   ```sh
   cd redalert2
   RA2_HTTP=1 RA2_LOCAL_RELAY_DEVELOPMENT_SHA=$(git rev-parse HEAD) bun run dev --host 127.0.0.1 --port 4000
   ```

   Open `http://127.0.0.1:4000` in a desktop Chromium-based browser. Use this
   same local address on **each** computer, not the host computer's web page
   over an insecure LAN IP. The local origin keeps normal browser storage and
   secure-context APIs available. On Windows use the equivalent PowerShell
   environment settings `$env:RA2_HTTP='1'` and
   `$env:RA2_LOCAL_RELAY_DEVELOPMENT_SHA=(git rev-parse HEAD)` before the command.
   Both QA checkouts must actually be the same revision and use the same ID.

2. On the host machine, determine its actual private IPv4 address on the
   shared Wi-Fi/Ethernet network (e.g. `ipconfig` on Windows or `ip -4 addr`
   on Linux). With Bun installed and the two relay scripts next to each other,
   run this example **replacing the address with your host's private IPv4**:

   ```sh
   bun scripts/lan-relay.ts --listen 192.168.1.20 --port 4001 --development $(git rev-parse HEAD)
   ```

   For a portable bundle, the recommended host path runs the packaged
   launcher and relay together. Stop the ordinary host launcher first, if
   running, to retain the same browser storage URL. From the fully extracted
   package folder containing `serve.mjs`, both relay scripts and
   `PROTOTYPE.json`, run (replace the private IPv4 as above):

   ```sh
   bun serve.mjs --lan-host 192.168.1.20
   ```

   This still serves web assets only on the host's loopback origin, starts
   the existing packaged Bun relay as its own child, and prints the normal
   launcher URL and separate host/guest codes after the exact package identity
   and explicit relay address/port are verified. The ordinary launcher does
   not start any relay unless `--lan-host` is provided. `--relay-port 4001`
   is the default; use a different port deliberately if needed. The combined
   launcher automatically admits its actual local web Origin, including a
   deliberate nondefault `--port`. For another client's deliberately changed
   browser launcher port, explicitly add its exact local Origin, e.g.
   `--lan-origin http://127.0.0.1:4002`. It does not install Bun, configure
   firewalls, select a network interface or broaden Origin acceptance.
   Use `--lan-host 127.0.0.1` only for one-computer testing.
   Ctrl+C stops the combined launcher and its owned relay.

   The separate portable relay command remains
   `bun lan-relay.ts --listen ...` with no `--development` flag (the packaged
   relay derives its required source commit from that manifest). Development IDs
   cannot join portable rooms. For one-computer testing only, use
   `--listen 127.0.0.1`. Leave the relay terminal running. If necessary,
   allow inbound TCP **4001 only on your trusted private LAN** in the host's
   firewall. Do not enable router port forwarding or publish the host
   endpoint. AP/client isolation on guest Wi-Fi can prevent local connections.

3. In the host's game, enter **LAN / Local Multiplayer → Create Room** and
   choose the mode and map. In the waiting room choose **Local Relay** and
   paste the **host code** printed by the relay. Keep that code private; it is
   different from the guest code.

4. Send the printed **guest code** only to the friends you want in this room.
   After the host connects, guests enter **LAN / Local Multiplayer → Local
   Relay**, paste the guest code, and connect. Each client must choose a
   distinct Player Name. If a name is already in use, close the join dialog,
   change the Player Name on the entry screen and reconnect with the same
   guest code. In some browser versions a local-network permission may
   appear; allow only your known local host.
   Do not use the QR dialog for this transport.

5. Choose the slots/teams. A custom map is transferred automatically;
   an official map must already be installed identically on each client.
   Start is enabled only once at least two players are assigned, connected,
   and have verified the exact selected map. Changing the host map retains
   other room settings and re-verifies the new map before Start.

The relay is one transient room, with no late join after match start and no
host migration. The host leaving closes the room for everyone. To start a
fresh match, leave the room, stop the relay, and start it again to generate
new codes (restart the combined host launcher if you used that option). If guests cannot connect, verify the host connected first, all players and the host use the same exact updated ZIP, both
devices are on the same trusted LAN (not isolated guest Wi-Fi), the host address
and port match the code, and the firewall allows the private connection.
The default accepted HTTP Origins are exactly localhost/127.0.0.1 port 4000.
For a deliberate alternate localhost launcher port, add e.g.
`--origin http://127.0.0.1:4002`. Other hosts, HTTPS, and native WebView
Origins are intentionally excluded.

## Trust and bounds

Use only a trusted private network. The room codes are random 128-bit tokens;
the server has separate host and guest admission codes, accepts an exact local
Origin, rejects wildcard/public addresses, binds only the explicitly named
private address, authenticates the transport sender and roster, refuses
duplicate exact player names before admission (and closes a client attempting
a conflicting in-room rename), and blocks guest host-only messages. Case and
internal whitespace remain significant, consistent with exact game player
names. Connections, payload sizes, initial authentication time, traffic rate
and backpressure buffers are bounded; oversized/congested
connections are closed rather than dropping decisive messages. It admits at
most nine members and stops new guest admission when the host starts.

This prototype uses **plaintext local WebSocket**, not TLS. Anyone who can
observe or modify traffic on an untrusted network might read or misuse codes;
do not reuse/share them publicly. The relay reads only its own package manifest at CLI startup; it does not read game files, execute game
actions, or persist room data. The build-ID handshake prevents accidental mismatched packages, not malicious clients forging their identity. It is not an internet multiplayer backend, a
stock CnCNet compatibility claim, or authentication against malicious game
clients.

The native Android/iOS WebViews and packaged Tauri clients are **not qualified
for this relay route**; no cleartext security exceptions are added. Desktop
clients should use the local browser launcher. Physical desktop-to-desktop
LAN acceptance and browser local-network permissions/firewall compatibility
still need actual device testing.

## Qualification

From `redalert2/`, with Bun and Playwright Chromium installed:

```sh
bun test src/test/network/LanRelay.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-lan-relay.ts
```

The socket security test uses a real loopback relay: no public/wildcard bind,
wrong Origin, missing/foreign/old build identity, guest-before-host, invalid/duplicate authentication, guest
spoofed host-state message, late join, oversized payload, member cap and host
departure are rejected/handled. The Chromium fixture uses two independent
browser contexts, each through the actual screen's Local Relay sidebar and
React modal, and each with a real WebSocket to the Bun loopback relay (not
WebRTC, MessageChannel, request mocking or simulated sockets). The guest
first uses a different compiled build ID and is visibly refused before room
admission, then updates to the matching build, is refused if their profile
uses the existing host name, edits the actual Player Name field and joins
with a distinct name. Pre-start guest departure revokes Start availability;
the same browser and peer ID can rejoin through the modal and verify the map
anew. A host changes one synthetic map to a different synthetic map; both pages verify the same
new map, retain the guest color/seat/AI/credits, and chat. Both independently
create a normal game world and submit ordinary serialized movement commands;
300 per-tick state hashes match, both units arrive at the selected tiles, and
host departure disconnects the other browser. No protected assets, public
server traffic or page errors. This qualifies the real protocol over TCP on
one machine, not a real second physical device, installed game content,
rendered combat, or an entire completed match.
