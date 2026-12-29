# LAN match content finalization

The menu objects are constructed before the first actual LAN entry. A
`LanRoomSession` previously froze the current shell content fingerprint in
its constructor. A deferred map archive can supply hashable simulation
INIs; after the archive mounts and effective rules are refreshed, this
fingerprint no longer identifies the prepared match. Two installations can
therefore advertise the same shell fingerprint while their actual rules
differ. The final launch handler can also reject a valid same-content room
because its old descriptor is stale. This is the LAN part of CL-03 in
[CONTENT_LOADING_WORKPLAN.md](CONTENT_LOADING_WORKPLAN.md).

## Admission boundary

- LAN entry, not general menu construction, finalizes the deferred local map
  archive graph and effective match rules before presenting room controls.
  The inactive room adopts that exact content identity and the local
  pregame controls receive the freshly prepared rules/modes. An already
  connected room cannot be relabelled; changed content requires leaving and
  joining again.
- Both actual room and start descriptors carry the prepared identity.
  GameScreen verifies it against locally prepared content. The actual
  selected map bytes must match the verified room's digest **and** size,
  including maps loaded locally as official content and supplied map bytes.
- After GameLoader constructs the game, the LAN path refreshes any newly
  mounted archive generation and checks the identity again. A changed
  identity disposes that game before the player or lockstep simulation is
  admitted. New LAN replay headers record the prepared identity, not the
  constructor's shell identity; historical replay admission is unchanged.
- Existing local campaign/skirmish preparation keeps the same implementation
  and public entry point. Normal shell boot and map-catalog discovery are
  unchanged. This does not widen network map include support or claim that
  the existing CRC-based content/map identity covers every possible game
  input, detects in-place file modifications, or establishes retail parity.

## Qualification

`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-lan-prepared-content.ts`
from `redalert2/` uses only authored local fixtures. Three actual LAN
entry screens mount the same lightweight menu rules and either identical
or distinct deferred rules. On pre-change source bfbbaad, all advertise
shell 7af9cabb despite final IDs d484bd58 / bd245bd2; two otherwise compatible
room peers with different **prepared** inputs can Start. The repaired
entry binds the actual prepared identities, accepts equal peers and
prevents the different peer from starting.

The gate uses the real room and match sessions with a local in-memory
message link, actual GameScreen map admission, actual GameFactory and
LanLockstepTurnManager. Only artwork/terrain, support validation and view
rendering have authored seams. Two identical peers enter Blue/Amber and
run 10 real matching lockstep turns with identical hashes. The actual
official map loader reads the agreed map. Changed transferred bytes, a
stale shell identity, and an absent identity are rejected before game
allocation. Mounting an additional authored effective rule archive while
constructing the game causes rejection and disposal before admission.
The candidate passes on Chromium 147.0.7727.0 with no page or off-origin
errors. The focused/adjacent LAN room, map change, deferred engine, campaign
and replay scope checks pass 31/31 (166 assertions); both TypeScript entry
and e2e pass. This is not a physical LAN, native device, public service or
original-assets qualification.
