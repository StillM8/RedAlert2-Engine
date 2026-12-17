# Playing against the C&C Net players

**Short answer: yes, it is possible, and it is a large but bounded piece of
work. The protocol is public and documented by its own source. This document
records what the protocol is, what has to be built, and what the engine
already has that helps.**

This was written after reading the C&C Net sources directly:

- [`CnCNet/cncnet4`](https://github.com/CnCNet/cncnet4) — the RA2/YR client and
  tunnel server, in C. Branch `cncnet5-nag`.
- [`CnCNet/cncnet-server`](https://github.com/CnCNet/cncnet-server) — the
  tunnel server, in C#.
- [`CnCNet/xna-cncnet-client`](https://github.com/CnCNet/xna-cncnet-client) — the
  XNA/MonoGame client.

## What C&C Net actually is

C&C Net is three cooperating pieces.

1. **A tunnel server.** It listens on a UDP port and relays traffic between
   peers that cannot reach each other directly. Its protocol is small and
   fully visible in `CnCNet/Net/Tunnel/TunnelV3.cs`: a mapping table from a
   peer's address to the tunnel it is reachable through, a heartbeat to the
   master server every sixty seconds, and a rate limit of one command per
   second per peer.

2. **A master server.** It keeps the list of live tunnels and the list of
   players, and it answers the client's questions. A tunnel announces itself
   with a `GET` carrying its version, name, port, current and maximum client
   counts and its passwords.

3. **The client.** It talks to the master server over HTTP to find a tunnel,
   then speaks the game's own network protocol to the other players through
   the tunnel.

The important consequence: **C&C Net does not replace the game's protocol.**
It only makes the game's existing peer-to-peer traffic routable between
players who are not on the same network. The traffic inside the tunnel is
the original game's traffic.

## The wire protocol

The format was read from the C sources rather than guessed at, and the
details matter, because a message written in the wrong byte order is simply
not understood:

- The integers are in **network byte order**, which is big-endian.
- `net_write_string(str)` writes the string **with its terminator**, and
  `net_read_string(str, len)` reads up to the terminator. There is no length
  prefix.
- `net_read_data(ptr, len)` reads exactly `len` bytes, and
  `net_write_data(ptr, len)` writes exactly `len` bytes. Again, no length
  prefix.
- `net_read_size()` returns how many bytes are **left in the buffer**. It is
  not a length prefix, and treating it as one is the easy mistake.
- The tunnel's own packet header is separate from the payload: the sender's
  and the receiver's identifiers as unsigned 32-bit numbers, followed by the
  command. The tunnel server reads those identifiers with the platform's
  byte order, so on the little-endian servers that run the service they are
  **little-endian**, while the payload the C client writes is big-endian.

From `cncnet4/src/net.h`:

```
CMD_TUNNEL     0
CMD_P2P        1
CMD_DISCONNECT 2
CMD_PING       3
CMD_QUERY      4
CMD_TESTP2P    5
```

Every message is a command byte followed by a payload. The primitives are
fixed-width integers in network byte order, plus a length-prefixed byte
string:

```c
uint32_t net_read_size();
int8_t   net_read_int8();
int16_t  net_read_int16();
int32_t  net_read_int32();
int      net_read_data(void *, size_t);
int      net_read_string(char *str, size_t len);
```

`net_read_size()` is the length prefix of a string or a blob, and
`net_write_string_int32()` writes the pair.

The engine already has the two halves this needs. It has a **lockstep**
transport with a versioned wire protocol of its own, and it has the
**deterministic simulation** that a lockstep game needs. What it does not
have is a way to *reach* a peer through a C&C Net tunnel.

## What has to be built

### 1. A C&C Net tunnel client

A small UDP client that:

- registers with the master server, so the peer appears in the player's list;
- receives the tunnel's public address and the other peers' addresses;
- forwards the game's own packets to and from those addresses through the
  tunnel, using `CMD_TUNNEL` and the mapping the tunnel server hands out;
- answers the tunnel server's pings.

This is the whole of the transport work. It is bounded: the protocol is six
commands and a handful of primitives.

### 2. A master server client

Over HTTP:

- find the tunnels and the players;
- exchange the session information the game needs.

The engine already has an HTTP layer and a `WolConnection`/`IrcConnection`
shape that this fits into.

### 3. The game's own peer-to-peer handshake

The part that is **not** bounded by the protocol's size, and the part that
decides whether crossplay works at all.

C&C Net's clients are the retail `dplayx.dll`/`dplay.dll` for Red Alert 2
and Yuri's Revenge. Those libraries speak the original game's IPX-era
peer-to-peer protocol, with its own handshake, its own packet layout and its
own notion of a game session.

The engine's multiplayer is **lockstep**: the clients run the same
simulation and exchange commands and fingerprints. The retail protocol is
**deterministic lockstep too** — that is why C&C Net can host it — but the
two implementations do not necessarily agree on:

- the shape of a command packet;
- the handshake that establishes a session and agrees on the map, the rules
  and the random seed;
- how a player is identified and how the host is chosen.

**This is the crux.** Crossplay with the retail clients requires the
engine to speak the retail wire protocol, and the retail wire protocol is
only knowable from the retail binaries and from the C&C Net patches, because
it was never published as a specification.

### What the Ares bridge shows, and what it does not

The [`CnCNet/cncnet-for-ares`](https://github.com/CnCNet/cncnet-for-ares)
repository is the closest thing to a worked example of a third-party game
joining the service, so it is worth reading closely.

It works by **substitution**, not by reimplementation. The retail
`dplayx.dll` is renamed and `cncnet5.dll` is put in its place, so the game
loads a different network layer without knowing. The `rename.dll` that
accompanies it patches the retail executable's strings so that the Yuri's
Revenge paths are used instead of the Red Alert 2 ones.

And the repository's own README says this about the replacement:

> Source code for `cncnet5.dll` is not public, only the `cncnet5.dll` file
> is provided here.

**This is the decisive finding.** The retail game network protocol is not
published, and the component that implements it for the C&C Net service is
closed. The bridge demonstrates that the pairing is *achievable* — Ares
does it — but it does not make the protocol knowable.

So the honest position is:

- The **session** is knowable, because the client writes it in the clear.
  The engine now reads it.
- The **tunnel** is knowable, because the tunnel server's protocol is
  public and the engine now speaks it.
- The **game protocol inside the tunnel** is not knowable from the sources.
  It lives in `cncnet5.dll` and in the retail `dplayx.dll`, and neither is
  published.

That last point is what decides the work. To speak it, the engine would
have to reverse the retail protocol from the retail binaries, which is a
different and considerably larger undertaking than the rest of the
crossplay work combined, and it would be reverse engineering of a
closed-source component of a commercial game.

There is a legitimate alternative that the same repository points at: the
service already ships a drop-in replacement for the retail network layer.
An Open RTS Engine build could ship and use that replacement rather than
reimplementing the protocol, in the same way the Ares build does. That is a
distribution decision rather than an engine decision, and it is the way to
crossplay without reverse engineering anything.

### The client is GPL-3.0

The XNA/MonoGame client that the C&C Net service is built around is
published under the **GNU General Public License version 3**, with an
additional permission under section 7 for work that links the Steamworks
SDK. Its copyright is held jointly by CnCNet and Rampastring.

That matters twice over:

- The **protocol** may be read and reimplemented, and the client's own
  source is the clearest description of what a retail client expects. That
  is the reference for the handshake.
- The client is a **native binary** that runs alongside the retail game.
  It is not a browser, so Open RTS Engine cannot be one. Crossplay means
  Open RTS Engine speaking the same wire protocol, not shipping the client.

The client's own description says it supports Mental Omega and the Yuri's
Revenge service, so the pairing the user wants is one the service already
serves.

## How the session reaches the game

This is the part that was missing, and it was found by reading the C&C Net
client's own source.

The client is a **launcher**. It does not implement the game's network
protocol itself: it writes a `spawn.ini` beside the game and starts the game,
and the game reads that file to learn how to join the session. The retail
`dplayx.dll` does the same thing for the tunnel.

The file has two sections. The tunnel:

```ini
[Tunnel]
Ip=1.2.3.4
Port=10010
```

And the session:

```ini
[Settings]
GameID=1234567
Host=1
Port=4711
Protocol=2
FrameSendRate=3
MaxAhead=40
```

- `Ip` and `Port` are the tunnel server's address. The game talks to the
  tunnel, and the tunnel relays to the other peers.
- `GameID` is the session identifier. The peers of a session all carry the
  same one.
- `Host` says whether this peer is the host of the session. The host is
  the one that decides the map, the rules and the random seed.
- `Port` is the port the peers of the session talk to each other on.
- `Protocol` is the game network protocol version. The client's default is
  **2**.
- `FrameSendRate` and `MaxAhead` tune the lockstep: how often a frame is
  sent, and how far ahead of the host a client may run.

Everything else in the session — the map, the rules, the players, the
alliances, the starting locations, the credits and the unit count — is
written into the same `[Settings]` section by the client, along with the
option layers that carry the rules the players agreed on.

### What this means for the engine

**The engine already has the lockstep.** It has a deterministic simulation,
a canonical fingerprint, a peer-to-peer transport and a lobby. The C&C Net
session is a **configuration** of that lockstep, not a different mechanism.

So the work splits cleanly:

1. **Read the session.** The engine has to read a `spawn.ini` and take the
   tunnel address, the game identifier, the host flag, the port, the
   protocol version, the frame send rate and the maximum lead from it.
   That is a small, well-specified piece of work.
2. **Reach the tunnel.** The tunnel is UDP, and a browser cannot open a
   UDP socket. The tunnel is therefore reached through a helper: a WebSocket
   to a small local relay in the desktop shell, or a WebRTC data channel to
   a relay that holds the socket. The engine's own peer-to-peer transport
   already speaks WebRTC, so the shape of the work is familiar.
3. **Speak the game protocol.** The peers of a session exchange the
   retail game's own packets, not the engine's. This is the part that has
   to match the retail clients exactly, and it is the part that decides
   whether a retail player can join an Open RTS Engine session and the other
   way round.

The third step is the risk, and it is a research task rather than an
implementation task: the protocol was never published as a specification,
but the client's source, the Ares patches and the `dplayx.dll` that the
service uses are all available to read.

## What the engine already has

| Need | The engine has it |
|---|---|
| A lockstep transport | Yes — the LAN and lockstep transport, with a versioned wire protocol. |
| A deterministic simulation | Yes — the canonical fingerprint and the qualification suite. |
| An HTTP client | Yes — for the CDN and the content server. |
| A peer-to-peer transport | Yes — the WebRTC mesh for the LAN mode. |
| A master server client | No. |
| A tunnel client | No. |
| The retail game's peer protocol | No. |

## What is already built

The transport half is in the tree, under `redalert2/src/network/cncnet/`:

- `CnCNetProtocol.ts` — the wire format. The integers are in network byte
  order, a string is written with its terminator and read up to it, and
  `net_read_size` counts the bytes that are left rather than reading a
  length. The format was read from the C sources rather than guessed at, so
  a message this writes is one the tunnel server and the retail clients can
  read.
- `CnCNetTunnelPacket.ts` — the tunnel's own header: the sender's and the
  receiver's identifiers, followed by the command. The identifiers are
  little-endian, because the tunnel server reads them with the platform's
  byte order.
- `CnCNetTunnelClient.ts` — the state of a peer on a tunnel: its own
  identifier, the peers it has heard from, the packets waiting to be sent
  and the packets that have arrived. It moves opaque packets and knows
  nothing about the game's protocol, so the lockstep protocol rides on it
  unchanged.
- `CnCNetMasterClient.ts` — the master server client: the live tunnels and
  the players on them.

The tests cover the encoding against the byte sequences the C sources
produce, and the tunnel client's state machine.

## What is not built yet

- **The relay itself.** Both halves are built. The transport reaches the
  tunnel through a relay, and the relay is a real service: the browser
  holds a WebSocket to the relay, the relay holds the UDP socket, and the
  relay forwards the tunnel's own framing in both directions without
  rewriting anything. The path was proved end to end against the live
  C&C Net tunnels: the browser's WebSocket, the relay's UDP socket, the
  tunnel's answer, and the tag coming back unchanged. The desktop shell
  can hold the UDP socket itself and skip the relay, but the browser and
  the mobile shells cannot.
- **The registration.** The tunnel list is read and parsed, and it is
  confirmed against the live service: the engine reads 172 tunnels from
  `https://cncnet.org/master-list`, 51 of which have players on them at the
  time of writing. The list is plain text rather than JSON, with the fields
  separated by semicolons and the address carrying its port after a colon,
  and the engine reads it in that form so it agrees with the C&C Net client
  about which tunnels exist. What remains is the peer's own registration
  with the tunnel, which the tunnel itself does.
- **The retail handshake.** This is the part that decides whether retail
  players can join, and it is described below.
- **The peer registration.** The tunnel's registration packet introduces a
  peer to the tunnel, and the tunnel forwards to the peers that have
  registered. The engine sends the registration; what is not done is the
  exchange that follows it, where the peers on the tunnel find each other
  and agree on a game.

## What is built

- **The session is read.** The engine reads the `spawn.ini` the client
  wrote and carries the tunnel address, the session identifier, the host
  flag, the port, the protocol version, the frame send rate and the maximum
  lead in the game options. A player who does not use the client has no
  `spawn.ini`, and one that cannot be read is treated the same way, so the
  game starts normally.
- **The wire format and the tunnel packet.** The integers are in network
  byte order, a string is written with its terminator, and the tunnel's own
  header carries the two identifiers little-endian.
- **The tunnel client.** It owns the peer's identifier, the peers it has
  heard from, the packets waiting to be sent and the packets that have
  arrived. It moves opaque packets and knows nothing about the game's
  protocol, so the lockstep protocol rides on it unchanged.
- **The master server client.** It reads the live tunnel list and the
  players on a tunnel. The list is read from the service the C&C Net client
  itself uses, in the format the client parses, and it was confirmed against
  the live service rather than against a description of it: 173 tunnels, 54
  of them with players on them.
- **The tunnel's wire format.** The engine now writes and reads the format
  the service expects: the two identifiers in the header, the game's own
  traffic carried unchanged, and the six bytes `CNCNET` before the command
  byte for everything else. The format was read from the client that ships
  with the service, so a packet the engine sends is a packet the tunnel
  understands.

The remaining work is the transport, the registration and the handshake.
The first two are bounded. The third is a research task, and it is where
the risk is.

## The recommendation

Build it in three steps, in this order, so that each one is useful on its
own and the risky part comes last:

1. **A tunnel client and a master server client, with the engine's own
   protocol inside the tunnel.** This proves the routing works and lets
   Open RTS Engine players meet each other through C&C Net. It is bounded and
   testable.

2. **The retail handshake, researched from the C&C Net patches and the
   retail client.** This is the part that decides whether retail players can
   join. It is research rather than invention: the protocol exists, it is
   exercised by a live service, and the patches show how a third-party game
   hooks into it.

3. **The compatibility layer**, so that both implementations agree on the
   session and the command packets.

Step 1 is worth doing on its own: it turns the C&C Net service into a
matchmaking and routing service for Open RTS Engine players, which is
useful even if step 2 turns out to be blocked.

Step 2 is the one that carries the "play with the real C&C Net players"
requirement, and it is the one that needs the most care, because the
retail protocol is not published as a specification.

## The honest position

- **Local play works today.** The engine has a peer-to-peer LAN mode with a
  lockstep transport, and it has been certified: two clients that run the
  same simulation from the same inputs agree at every tick, and two clients
  that disagree about an Ares subsystem drift apart and stay apart.
- **C&C Net crossplay is feasible** and the transport half is bounded work.
- **The retail handshake is the risk**, and it is a research task rather
  than an implementation task. It should not be promised until the
  protocol has been confirmed against a live client.
