# Mobile touch gesture safety

One-finger taps continue to select a unit or activate a sidebar item. Two-finger taps continue to provide an intentional right click. Two-finger movement and pinch-to-zoom are camera gestures, not clicks. A cancelled touch should release held interaction state without issuing an order; a third finger aborts the current gesture.

Previously, the pointer layer dispatched a sidebar or minimap click even after a cancelled synthetic mouseup. The compiled mobile fixture reproduced this as a real serialized **Add to queue TESTPOWER** action when Chromium cancelled a held finger. A centered two-finger pinch also used to emit a right button click despite performing zoom.

```sh
cd redalert2
bun test src/test/gui/PointerTouchGesture.test.ts src/test/gui/WorldInteractionGesture.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-sidebar-touch.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-sidebar-pointer.ts
```

The touch gate uses actual Chromium touch contacts in a 875×495 CSS-pixel device viewport with a fractional 0.66 canvas transform, the native pointer code, sidebar hitboxes and the production queue handler. It verifies cancellation and pinching produce no queue command, a deliberate one-finger tap adds an item, a deliberate two-finger tap pauses that queue, and an out-and-back pan does not click. A subsequent tap reaches the other factory's queue. The desktop pointer gate remains the neighboring mouse/pointer-lock control.

The hitboxes and queues are authored engine-only fixtures. Neither a real phone nor commercial game files were used. Physical-device input, actual camera rendering at varying zoom levels and a full match remain separate acceptance checks.
