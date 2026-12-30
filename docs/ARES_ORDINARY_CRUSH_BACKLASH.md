# Ares ordinary crush backlash and rank-layer semantics (B89 source candidate)

Status: **source-only, tests unrun**. This is a narrow generic compatibility
slice on the B88r3 source, not native Ares or named-mod certification.

## Frozen reference

- Ares manual source, commit `84147a4f224d106f3b1ab503a4a07bf8fed3d6ab`,
  `_sources/new/crushdamage.txt`, blob
  `b0d1da02b4c9b1cfb45245b744eedf74fd483547`: the crushed object's type and
  rank select a hit-point amount for the **crushing object**. The default
  amount is zero; default warhead is the configured C4 warhead. A later
  authored base rank value resets the earlier explicit ranks, and rank keys
  in the same layer override that base.
- Antares 3.0p1 source, pinned commit `419626d`, `src/Ext/Techno/Hooks.cpp`,
  `UnitClass_CrushCell_CrushDamage`: the crusher receives the selected
  victim-authored damage with no attacking object or house. It is a direct
  receive-damage call, not a warhead detonation around the victim.
- The separate OmniCrusher/Aggressive approach hook does not establish
  parity with the engine's existing broad crush-loop policy. It is not
  changed here.

## Scope and implementation

The existing movement loop discovers a real crushable enemy object on the
entered tile and owns its ordinary destruction and kill attribution. The
previous crush-damage path called a detonation on the **victim** using the
crusher as source. The new branch uses the actual crusher as damage receiver,
the victim's actual rank, the selected existing warhead, and the ordinary
existing armor/protection computation. It applies positive integral damage
strictly below current crusher HP with no attacking source. Zero effectiveness
does not create a body damage event. Even a plain positive-spread warhead
does not turn this direct receive call into area damage. The subsequent
victim crush lifecycle, normal owner attribution and later movement remain
the caller's responsibility.

Admission is limited to an actual spawned, undestroyed, non-crashing
hostile ground walking infantry and ordinary tracked ground Drive vehicle,
with explicit Crusher/Crushable on the corresponding types, the same
actual tile, normal non-teleport movement, no bridge, no deployed infantry or DeployerTrait, no live transport,
conversion, powered-unit/operator, cloak, harvester, disguise, attach-effect,
crashable/shield special trait, active parasite infestation, magnetization,
berserk, protection/EMP, driver/hijacker, mind-control, warp, limbo or bunker
route, no inherited type, no OmniCrusher
or OmniCrusher.Aggressive authored special route, and no NPatch or Phobos
edition. Authored damage fields must be decimal nonnegative scalar integers;
the selected warhead must be a plain conventional body-damage configuration.
Nonordinary and malformed cases, unsupported special-effect warheads, signed
negative amounts and damage that would lethally remove the moving crusher
retain the *previous engine path*; native parity is not claimed for those
cases. No new death sequencing or global Warhead/movement/codec behavior is
introduced. A generic mod may opt into the exact authored ordinary form;
stock without the new keys retains its existing behavior.

| Layer | Behavior |
|---|---|
| Engine profile, then custom rules | Select the new reset only in the ordinary edition pair. |
| GameFactory mod, additional rules, map | Same explicit selection during existing merges. |
| Registered ordinary walking infantry | Valid nonnegative scalar base in a later layer deletes earlier rank keys before existing merge. Explicit same-layer rank entries then win normally. |
| No base, malformed rank/damage values, inherited/special/ambiguous type, mixed or other edition | Historical merge, including prior Bounty semantics, as before. |

The reset examines actual effective catalog semantics (including numeric-list
append behavior), explicit conventional locomotor, ground infantry movement
zone, foot speed, crushable tag, no naval/considered-aircraft/balloon hover,
and no passengers or inheritance. The shared authored check also holds
earlier or later deploy/conversion, cloak, robot/powered/operator, economy
harvester/slave, disguise, crashable/exploding/gattling/engineer/agent,
attach-effect and special veteran-ability declarations. Ordinary explicit
negative scalar boolean flags remain allowed; special payload keys and
ambiguous boolean fields are not interpreted by this slice. It does not rewrite other INI layers.
There is no new state shape. The combined integrator must append a new
simulation compatibility fingerprint for this behavior (proposed global
`|ares-ordinary-crush-backlash-rank-layer-v1` immediately after ordinary
building crew), update historical/current admission tests, and preserve all
previous marker suffixes; this isolated lane intentionally does not edit the
shared marker.

## Authored test plan

Run once within the combined focused/full qualification, after independent
source review and correct combined marker. The two new files are
`redalert2/src/test/game/AresOrdinaryCrushDamage.test.ts` (17 cases) and
`redalert2/src/test/game/AresCrushDamageRankLayer.test.ts` (20 cases, including
17 genuine gameplay cases and three source-level production merge controls).

- Real authored small skirmish, actual local ActionsApi coordinate Move
  into a hostile infantry's cell, settle at that cell, then another
  ordinary Move to a distinct cell. Observe actual object identity, health,
  physical arrival/continued movement, damage and destroy events, source
  attribution, kill count and independent neighboring infantry HP.
- Default C4, explicit armor modifier, direct rather than area damage with
  a spread warhead, zero verses, omitted/zero/malformed/repeated-array,
  lethal/negative held controls, NPatch/Phobos/mixed held controls. Actual
  held ordinary tile crushes following genuine remote-player DeploySelected
  of the same victim (one real event and deployed stance), tracked harvester
  with its real factory-installed HarvesterTrait, a genuinely self-cloaked
  victim, and authored Convert.Script with a real conversion trait but no
  scripted conversion input. These special cases require actual legacy
  victim HP damage with original crusher attribution and unchanged crusher
  HP, not simply an absent direct hit.
- Actual authored rookie/veteran/elite object rank; earlier differing rank
  values, newly authored map base reset, same-layer rank override, rank-only
  merge, zero reset, malformed hold, mixed/other edition hold, and two
  additional genuine ranked deployed/convert special cases retaining their
  earlier ranks despite a later base.
- Actual INI merge controls: profile catalog append, country replacement,
  Bounty adjacent behavior, later custom base, inactive flag, ambiguous
  catalog, special and non-scalar configurations. Both the earlier and
  later layers independently hold explicit special authored configurations.

The examples use wholly fictional type names/data, no original or owner
assets, no external/native play, no hidden save/trigger manipulation. Tests
emit `ARES_CRUSH_RECEIVER` and `ARES_CRUSH_RANK_LAYER` only after actual
assertions; these remain planned observations, not obtained results. If
ordinary movement cannot naturally reach the authored cell, or any actual
assertion/compiler diagnostic fails, hold and review rather than force a
state or rewrite expectations. No runtime tests, build, browser, or public
change is part of this isolated source delivery.
