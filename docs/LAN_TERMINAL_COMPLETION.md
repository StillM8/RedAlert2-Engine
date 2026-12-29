# LAN terminal turn completion

A normal global result must not disconnect the transport while another
independent peer is still consuming the same already-submitted final
turn. With the former immediate `GameScreen.onGameEnd` leave, the local
relay could close as the winner ended first; the slower client elected a
new control peer and rewrote the pending final turn to include an
ordinary disconnect `DropPlayer` for the actual winner. This was
observed in a private opt-in original stock RA2 match and in the
deterministic authored two-peer regression.

A global *no-hostiles* end now holds its LAN session until the active
assigned peers' terminal-frontier acknowledgements agree (or the
bounded 15-second cleanup). After the normal synchronous terminal game
update completes, the existing match-level application-message transport
carries the exact current game ID, assigned sender, committed tick and
unsigned authoritative state hash. The existing local relay
authenticates the sender; manual mesh uses the same existing transport
identity binding as ordinary turn messages, not a newly asserted
cryptographic guarantee. Invalid identities/frontiers are rejected,
valid early acknowledgements retained, immutable duplicate claims
deduplicated, and mismatching frontiers never count as confirmation.
Terminal metadata does not set a game's status, fabricate an action,
change player state or change ordinary replay inputs/hash format.

A normal result screen still displays for at least its original five
seconds. The existing result popup is cleaned up before any stale
session return; a stale completion does not navigate or leave a newer
game. If the agreement times out, the result is explicitly unconfirmed
by LAN peers and cleanup remains bounded. For a slower peer which
already received the terminal-ready marker **and has the entire real
input turn buffered**, a subsequent transport close cannot rewrite that
one exact acknowledged frontier into a drop. Any missing batch, wrong
frontier, unrelated suspected active peer or subsequent turn follows
the normal disconnect policy. No missing input is fabricated.

This does not hold a purely local defeat in a larger still-hostile
match, explicit in-game Quit/Resign, or true mid-game departure.
Those retain the existing disconnect/drop handling.

## Authoritative regression gates

`bun test src/test/network/LanTerminalBarrier.test.ts` exercises the
actual match session in deterministic transport scheduling: complete
delayed consumption, early/duplicate/invalid and mismatching markers,
bounded unconfirmed cleanup, disposal, both roles' buffered exact
final frontier after close, missing/older/future frontier controls,
and a three-player mid-game departure with the surviving opponents
continuing normal lockstep.

`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-lan-terminal.ts`
uses two independent Chromium contexts, a real local WebSocket relay,
an authored legal two-player world, actual game/turn managers and
normal replay recorder plus the production GameScreen terminal handler
in a headless presentation adapter. The guest submits an ordinary
ObserveGame command; it is deliberately held at the last submitted
turn until the winner's terminal handler runs. The same fixture on
the immediate-leave baseline records a false additional DropPlayer.
The corrected scope requires identical actual winner/defeated world
state, complete committed replay input, equal final hash, the normal
Score route and clean transport close. This authored gate does not
claim full renderer/visual or original installed game acceptance; the
separate opt-in owned-stock gate uses the actual normal menus, game
renderers, ScoreScreens and Continue route.
