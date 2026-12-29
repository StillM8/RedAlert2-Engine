# NPatch Extended #169 B47: AI defense after Iron Curtain expiry

**Evidence only; scoped ordinary static defense.** The pinned
[NPatch #169 audit B47](NPatchExtended169Audit.json) requires AI defense
to reacquire a target after its Iron Curtain expires. The exact
combined B66 source already performs this in the ordinary authored
skirmish below. No production/runtime, AI scoring, targeting profile,
state codec or simulation version change is justified.

This is distinct from the existing [B41 human direct-target
qualification](NPatchExtended169IronCurtainTargeting.md): an ordinary
AI defense remains eligible to attack a protected target. It may
continue to fire, with damage actually nullified by Iron Curtain.
Continuous existing targeting is **not** counted as reacquisition.
Nor does expiry necessarily force a switch away from a different
valid live target.

## Actual skirmish and reacquisition

The real GameFactory creates one human Blue player and one actual
Brutal AI player, including its BuiltInBotAdapter, a live base and
a static authored WATCH building owned by that AI
(`@@AI1@@`). The authored player-controlled ground vehicle VAN
(700 HP, ID5) and alternate DECOY (1200 HP, ID6) have real
nonorganic rules. WATCH (ID4) is an ordinary base-defense structure,
with passive acquisition and retaliation enabled. The human support
structure supplies an actual Iron Curtain superweapon. Every human
attack, retreat and superweapon command goes through the ordinary
ActionsApi and SoloPlayTurnManager. No test assigns the AI's attack
target, task, health, timer, location, damage or ownership directly.

| Event or settled tick | Actual observed result |
| --- | --- |
| Attack command 1 | VAN actually fires, WATCH loses 15 HP; the AI's own WATCH fires back and actually deals 40 HP to VAN |
| Settled tick 2 | WATCH currentTarget=5 and actual AttackTask active; VAN HP660, then real Iron Curtain activation and withdrawal command |
| Tick 3–152 | Actual source iron-curtain and 150-frame countdown, VAN HP660; protection has not prevented AI target eligibility |
| Tick 41 | Actual attacker withdrawal breaks original target; WATCH clears target and AttackTask |
| Settled tick 42 | WATCH acquires alternate ID6 and actual AttackTask; DECOY HP1200→1160 from real shot |
| Tick 49 | VAN actually reaches commanded 17,24; fresh human attack order returns it |
| Fire ticks 129 and 141 | VAN has returned into normal range and attacks WATCH again while still protected; WATCH continues attacking DECOY |
| Settled ticks 152→153 | Last live Iron Curtain frame expires; VAN at 19,24 with HP660; DECOY still live; WATCH still targets ID6 |
| Tick 158 | Actual WATCH impact destroys DECOY with WATCH kill attribution |
| Settled ticks 159→160 | DECOY HP0 and WATCH clears target and task |
| Settled tick 161 | WATCH genuinely reacquires original ID5 with new AttackTask, Iron Curtain inactive |
| Fire/impact tick 162 | WATCH fires at VAN's real cell 19,24; actual HP660→620 by tick163 |
| Tick 210 | Original VAN still alive at HP180; WATCH still actively targeting it |

Thus there is an actual loss of the original target and a genuine
intervening target, not merely observing damage resume on an existing
attack. The original attacker returned and physically dealt game damage
before the protection expired. The alternate remains live for five
ticks after expiry; reacquisition follows the ordinary loss of that
alternate. The test does not claim that the timer itself forces or
prioritizes a new target.

## Independent controls

- Same real withdrawal/return lifecycle without Iron Curtain:
  VAN takes nonprotected damage during its retreat, HP660→300.
  It reaches the retreat cell at tick52 rather than49; actually
  fires again tick145. WATCH clears the same destroyed alternate
  tick160, reacquires original ID5 tick161 and damages HP300→260
  after its real shot at162. VAN eventually dies to WATCH tick190.
- Stock edition executes the same protected retreat/return and
  actual post-expiry switch, with the same event/tick/HP results.
- With a durable alternate (4000 authored HP), the original unit
  returns, fires, loses protection and stays alive at HP660, but
  WATCH correctly retains the still-live alternate through tick210.
  It does not automatically switch merely because the protection
  expired.
- Stationary protection (35 frames) deliberately tests the
  **different** continuous-existing-target path. The AI acquires
  the protected attacker and fires/impacts during protection;
  HP stays700 through tick35, protection expires tick36, and the
  ordinary next hit reduces HP to660 by tick39. The same path
  works in the stock control. With no protection the ordinary hit
  occurs immediately and the attacker eventually dies. With a
  second eligible attacker, the protected original remains a
  valid AI target, whereas in the unprotected control WATCH
  acquires the alternate after the original dies.
- Retaliation-only authored WATCH (`CanPassiveAquire=no`,
  `CanRetaliate=yes`) receives real incoming damage from VAN
  and records the pending retaliation target at tick2. It
  consumes the pending target and actually fires at tick3;
  the settled currentTarget is ID5 at tick4. The protected
  attacker remains HP700 through tick35, then after actual
  expiry and same-tick detonation reaches HP660 by tick36.
  The no-protection retaliation control takes the ordinary
  first hit and eventual loss. These are retaliation
  continuity controls, not new-target reacquisition claims.

## Evidence and limits

Eleven exact focused cases repeat each authored skirmish independently.
All 1,470 paired authoritative ticks match exactly, including
world/PRNG hashes, actual positions, spawning/HP, protection timer,
current and pending AI retaliation target IDs, actual AI task lists,
launch/fire/impact/kill events, and player action sequence.
The unchanged exact B66 baseline passed all 11 cases with 396
assertions. Offline Chromium 147.0.7727.0 passes 11/11, running precisely the same
simulation and assertions with the real browser engine bundle, including
the actual AI adapter, and disallows external resources, WebSockets,
page and console errors. No render/audio assets are needed for this
simulation-only contract.

Scope is one ordinary AI-owned **stationary** base defense in authored
skirmish, with standard nonorganic ground vehicles and genuine
superweapon/ordinary damage lifecycle. It does not qualify strategic
DefenceMission squad assignments, custom target-priority scoring,
native timing/AI, all unit classes, primary archive assets, active
save restoration or live multiplayer. No original artwork, audio,
music, native executables or live game services accessed.

Commands from `redalert2`:

- `RA2_AI_IRON_TRACE=yes bun test --timeout 60000 src/test/game/NpatchAiIronCurtainDefense.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-ai-iron-curtain-defense.ts`
