# NPatch Extended #169 B28: guard cursor during unwarp

LH_Mouse's [#169 manual, section 3 item 28](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) specifically describes using the Guard cursor over a friendly unit when Ctrl+Alt is held while the selected unit has not fully unwarped.

The authored fixture issues a genuine move order using the Chrono locomotor. The selected infantry or vehicle teleports to a new tile and enters the actual finite active-but-not-invulnerable unwarp interval. On B57 the two same-house cases showed the Select pointer; a separate allied-house case showed the Default pointer, rather than Guard. Six original unrelated controls already pass. This is not an attempt to recreate the original native erroneous Attack cursor.

For Extended #169, qualify a single live local ground infantry or vehicle with the Chrono locomotor, during the non-invulnerable active arrival interval, hovering another live friendly ground unit with precisely Ctrl+Alt. Show the Guard cursor. An ordinary click in that preview is consumed without selecting the other unit or queuing a deferred command; the existing simulation validation continues to reject orders while the actor is warped. This preserves the underlying lock and avoids an accidental command when the timer expires between input and execution. When unwarp expires, the ordinary Ctrl+Alt click dispatches a real GuardArea order normally. Force-attack submitted directly to the game during the active interval does not fire or damage the target.

Stock, enemy hover, Ctrl alone, Alt alone, minimap and ordinary nonwarped control paths are unchanged. The scoped click-versus-no-click fixture compares game hashes. Invulnerable temporal erasure, Chronosphere displacement rather than the native Chrono locomotor, airborne and mixed selections are not classified by this proof. The change is input presentation only, with no action or checkpoint schema or profile marker.

From `redalert2`:

- `bun test src/test/game/NpatchUnwarpGuard.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-unwarp-guard.ts`

The offline browser fixture invokes the actual input resolver, game factory, selection model, action queue and simulation. It records cursor identifiers and actual issued orders, without loading retail art or audio or permitting outside resources.
