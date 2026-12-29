# LAN touch room-entry chat focus

The waiting-room React mount (`LanSetup` → `LobbyForm` → `Chat` →
`ChatInput`) used to schedule text input focus one animation frame after
mount, including Android/touch clients. The entry/profile input itself
never requested focus. Mounting the waiting-room chat is not an explicit
request to type, and can cause a touch keyboard to cover the room.

The new optional `initialFocus` compose policy defaults to the previous
behavior. LAN waiting rooms disable it on touch-capable devices, coarse
pointers and mobile user agents; mouse/keyboard-only desktop composition
keeps the deferred focus. Tapping chat, explicit sending, recipient
changes, and other callers retain their existing behavior. The policy
is mount-only: subsequent room updates do not trigger a new focus.

## Focused regression

Against local base `9e8d6e1fdb2507be08ec0d4befb2249c9b89d44a`, the
unchanged waiting-room mount failed the new Chromium coarse-pointer
assertion: the guest chat input was focused after two animation frames.
The source change passes both focused Playwright scenarios:

```sh
cd redalert2
bunx playwright test --config=playwright.config.ts --project=smoke lanChatFocus.scenario.ts
```

The authored fixture renders the production LAN form and room/session
logic in isolated desktop and Pixel 7 touch-emulated browser contexts,
with the actual sidebar callbacks mounted as plain buttons and a
controlled peer-message bridge. It supplies no retail game content.
It observes no initial compose focus on touch host or guest, desktop
initial focus and Enter send, explicit touch compose/send, recipient
selection, receipt without unsolicited focus, Ready and Cancel Ready
propagation, and matching launch IDs after Start. Existing Start
eligibility (connection and map sync, not the Ready flag) is unchanged.

These are real browser DOM/touch component observations, not an Android
native IME test. No disposable Android SDK/emulator was available in the
qualification environment. A separate real WebRTC test disabled public
STUN: the first ICE gather timed out, and a loopback-enabled retry
completed offer/answer but did not deliver guest room state. That
transport gate remains unresolved; the deterministic test bridge does
not certify actual peer connectivity, a full game match, or CnCNet stock
crossplay. No public CnCNet connection was attempted.
