# NPatch Extended #169 B90: keyboard scroll across control loss

Bug fix 90 in the [maintainer's build-169 notes, section 3](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) concerns a direction key that the player holds when battlefield control goes offline. Releasing it elsewhere should not leave the camera moving when control returns.

The browser engine's game menu disconnects and reconnects `WorldInteraction`. On the Batch 35 baseline, two held arrows moved the camera from (0,0) to (30,30); after menu disable/enable and the next centered pointer event, the camera incorrectly advanced again to (60,60). Unsubscribing its frame callback hadn't cleared the copied forced direction, and centering the pointer resubscribed it. Losing window focus or hiding the document also let the camera continue: four more frames after blur took it to (150,150) without another key press.

On loss of control, drop queued pointer movement, clear held directions, stop the camera frame subscription, and discard both the pending edge and forced-scroll vectors immediately. A normal in-focus key release still defers cancellation by one render step so that a short tap between frames works. A visible visibility notification does not stop ongoing input. Window blur and hidden-document events are registered only while the battlefield owns its input handlers. The original menu hook and ordinary mouse-down cancellation remain in place.

This is a shared browser input-lifecycle correction, not a simulation rule. All profiles get working focus handling. The evidence for #169 is scoped to this B90 input behavior; no rules profile or replay marker changes, no keyboard orders or saved games are altered. Operating-system-specific focus behavior, native NPatch parity, full gameplay and other input devices are not qualified. The browser harness uses production WorldInteraction, ArrowScrollHandler, MapScrollHandler and CameraPan with an authored input surface, explicit render steps and no retail content.

From `redalert2/`:

    bun test src/test/gui/NpatchBattlefieldScrollFocus.test.ts src/test/gui/WorldInteractionGesture.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-battlefield-scroll.ts

The unit controls distinguish menu loss, window blur, document hidden versus visible, stale pre-blur pointer events, fresh independent key presses, and short taps. The Chromium gate sends actual arrow keys, moves focus to a separate iframe to release both held keys outside the battlefield document, and checks camera coordinates through return and an in-page menu cycle. Neither test uses per-tick simulation hashes; only local camera position is affected.
