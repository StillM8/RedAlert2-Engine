# First-run browser qualification

The game still expects an owned installation. These tests ship no game data, use a new Chromium profile and can run without a mod download, a network account, or a live multiplayer service.

For stock-input behavior inside an authored playable match (selection, Shift-click, group recall, movement, marquee, and a scripted victory), see [the independent offline match-controls gate](BROWSER_MATCH_CONTROLS.md).

## Reproduce

From `redalert2/`, install the locked dependencies with Bun. Start the Vite dev server on loopback (`RA2_HTTP=1 bun run dev --host 127.0.0.1`), and in another terminal run:

    RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-first-run.ts
    RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-menu-input.ts
    RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-engineer-lobby.ts

Use Vite's printed port if different. Set `RA2_CHROMIUM` for an installed Chromium executable. The **first** gate also runs against the compiled release: `bun run build`, then `RA2_HTTP=1 bunx vite preview --host 127.0.0.1`; point the command at its loopback URL. Optional `RA2_QA_SCREENSHOTS` stores local setup screenshots. The latter two checks import source modules and require the dev server. Run `bun test`, `bun run typecheck:entry` and `bun run build` for the unit/build gates.

## What was tested

- **Real application URL, not a test page.** Resized desktop from 1600×900 through 800×600, 740×550, 390×844, 320×568, 932×430 and 1140×760. A separate Chromium touch profile rotated 390×844 → 844×390 → 320×568 → 390×844. Measured whether the dialog fits and the URL field, archive control and Close button are actually hit. Verified a 44-CSS-pixel touch Close and a real tap into the field.
- **User input and recovery.** Keyboard activation of the archive button followed by platform Cancel keeps the typed URL and does not select the CDN. A mouse choice of a new, incomplete ZIP (an authored README, no retail data) reaches the real importer, displays a validation error, and returns to the chooser on OK. Reloading the page does not treat the failed import as a valid install. Shift+Tab and Space activate Close. Only the OS chooser result is substituted; no debug call picks a game-resource source. External requests and unhandled browser errors fail the check.
- **Main menu controls, isolated from retail artwork.** The actual HomeScreen model and MenuButton components run against a recording navigation controller: Tab/Enter requests Skirmish, Tab/Space requests Campaign, mouse requests Load Game and Options. Unavailable Fullscreen is disabled. No match was launched by this check.
- **Skirmish fixture.** The existing authored lobby check exercised a visible checkbox, reload of its saved choice, the Start callback and host/guest visibility. Its game host is a stub; this does not prove a real lobby, save or outcome.

At baseline `426d46e`, reducing a 1600px-wide window to 800px left the 24px Close button at x=1088 and the URL field unreachable. Cancelling the native archive picker resolved the entire setup as if the user had chosen the CDN. The former Close element was focusable but did not respond to Enter/Space. These are fixed in the setup and sidebar controls; no gameplay rules or retail data changed.

This evidence is **not** a full RA2, Yuri’s Revenge, Mental Omega or Reborn playthrough, an Android/iOS device run, a native extension test, a verified retail save, or public CnCNet interoperability. Use `scripts/playtest-match.ts` with an explicitly owned retail path for the match/save gates; do not publish the game files.
