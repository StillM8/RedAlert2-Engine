# NPatch Extended #169 F23: signed bunker penetration

Reference: [LH_Mouse, NPatch Extended #169 maintainer manual, feature 23](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), #169 version label, revision December 30, 2010. The source's inline tag explanations are interchanged: this candidate follows the described examples/inequalities and the sections where the tags are authored, using the BuildingType's BunkerProtectionLevel and the WarheadType's BunkerPenetrationLevel. The exact original implementation is not authenticated or native-executed.

When a normal positive body-damage hit reaches a garrisonable building in the explicitly selected YR #169 profile, compare the warhead's signed authored penetration with the building's signed authored protection. Strictly stronger positive penetration removes the last actual infantry entrant. Strictly stronger absolute negative penetration removes all occupants. For a negative protection threshold, a zero/default penetration can also remove the last entrant (our concrete interpretation of the manual's any-warhead statement). Equal/insufficient values or zero defaults do not penetrate. Bio Reactor battery garrisons are excluded by their existing occupant-power role, not by a new hardcoded ID. Fractional/unsafe numeric values are not treated as authored integral thresholds.

This applies per positive body-damage cell actually processed by the existing damage path. The building still receives its ordinary damage. A wider hit can remove more than one occupant; as each one is removed, the next current last entrant is used. Each occupant is destroyed through the existing world lifecycle with the actual attacker, preserving garrison membership removal, owner ledger, and empty temporary-garrison ownership reversion. The new behavior does not splice unrelated legacy occupancy arrays, change task/state serialization, or apply to status-only legacy EMP or temporal erasure. The chosen positive-body-hit gate avoids treating healing, zero verse/damage, or a hostile-filtered attack as an occupant death. Other profile routes (including Ares Urban Combat) are unchanged; native mixed-extension semantics and shield-specific effects are not qualified.

## Actual player actions

Three Amber infantry enter a normal occupied building in sequence through actual Occupy orders (IDs 4, 5, 6). Blue issues one ordinary Attack order. The fixture observes actual weapon events, building HP, garrison occupant IDs, live objects, owner ledger and the destruction event's actual source; it never writes occupancy, positions, health or death state.

| Case | Observed state |
|---|---|
| #169 protection=3, penetration=4 | Before fix: tick93 hit, building 1000→995 HP, all three remain. After fix: same hit/HP, only the last entrant 6 destroyed at tick93 with Blue attacker; IDs4,5 remain in garrison and owner ledger. |
| #169 protection=3, penetration=-4 | All three actual entrants destroyed once and attributed to original attacker; no occupants or dead owner-ledger entries, building remains at 995 HP. |
| Equal +3 / -3 or weaker +2, zero defaults | Existing garrison and HP behavior retained. |
| Non-#169 with +4 or -4 | Existing garrison preserved. |
| Negative protection=-1, ordinary unflagged/default-penetration hit | Last occupant removed, structure survives. |
| Bio Reactor battery garrison, protection=1, penetration=-5 | All actual energy occupants retained, 995 HP. |
| 2x2 garrison, cell spread 2, +4 vs 3 | One actual shot at tick75 processes multiple affected cells, building 1000→980 HP; occupants removed in order 6,5,4 and credited once each. |
| Force-ground attack with hostile-target mask | Actual shot occurs; 1000 HP and all original occupants preserved. |
| Actual neutral building originally claimed by Amber, -4 vs 3 | Final occupant removal returns the building to its retained neutral owner through normal garrison membership lifecycle; the building survives. |

Tests: `redalert2/src/test/game/NpatchExtended169BunkerPenetration.test.ts`. Original baseline had four failed penetration cases and two passing control groups. Final seven new authored tests plus fourteen Ares garrison/projectile/trench tests passed (21 focused, zero failures). Browser gate: `RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-bunker-penetration.ts` from the frontend. Chromium 158.0.8127.0 passed twelve authored bunker matches with zero page errors/external requests. Both frontend TypeScript build/e2e configurations passed on the exact source base.

Limitations: original threshold defaults/negative-zero edge, death-weapon/InfDeathAnim combinations, non-body damage, arbitrary multi-extension shield/UC interactions, untested building/terrain edge cases, native scoring and save/replay/crossplay equivalence are unverified. No native art or original retail assets needed for this authored skirmish gate.

Exact independent base 9e8d6e1fdb2507be08ec0d4befb2249c9b89d44a (eighth combined). Profile identity reserves npatch-v14 after F07b v12 and F11 v13; retain the later identity when integrating.
