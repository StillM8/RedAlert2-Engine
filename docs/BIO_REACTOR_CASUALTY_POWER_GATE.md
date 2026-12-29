# Authored paid battery casualties and Ares kill attribution

This is a **source-only, original-authored simulation regression**, not an
installed retail or Mental Omega casualty playthrough. The independent
[actual MO 3.3.6 healthy boarding/evacuation result](MO_UNIT_QUALIFICATION.md#actual-epsilon-archer--bio-reactor-correction-29-december-2026)
qualified the authored `ExtraPower=50` value for its original paid Archer and
Bio Reactor; it did not kill an occupant or establish stock/MO combat parity.

## Scope and before/after result

An authored two-human skirmish places a normally paid barracks and reactor,
then pays for two $75 infantry and sends both through ordinary Occupy orders.
An enemy attacks that reactor using the real projectile/warhead path, with
explicit generic Ares `UC.PassThrough` and fatal hit settings. The healthy
host, owner and other infantry remain unchanged when the first casualty is
removed. This is an authored pass-through extension route, **not** a claim that
an unmodified stock reactor accepts such attacks. Existing NPatch bunker
penetration continues to exclude energy-battery occupants.

On the exact previous production runtime `da2976c0` (tree
`44a28a303c1a0a4619c96ee4b0781abf49d0cf3e`), a genuine paid occupant died at
tick 381 and the ordinary destruction notification removed its membership,
but default +100 battery output stayed cached at 350 (house 1350), instead of
250 (house 1250). No power-change event was emitted. The same authored test
also failed for +50 on the integrated parser-corrected baseline (tree
`23f2c6e794fe9cecf9331ae1d68f9d4332d1dcc8`): host 250 / house 1250 stayed
stale rather than 200 / 1200. The casualty refresh is limited to a normal
same-owner, live, spawned and unwarped positive-power energy host, after the
existing roster removal. Temporary ownership, owner reversion and destroyed
hosts retain their existing lifecycle. It does not create any new occupants,
change combat or rewrite power state directly.

Both complete two-casualty cycles now pass through attributed destruction at
ticks 381 and 457 with unchanged live host HP 750:

| Authored battery amount | Host power: two → one → zero occupants | House power | Notifications |
| --- | --- | --- | --- |
| Default +100 | 350 → 250 → 150 | 1350 → 1250 → 1150 | One actual power-change event per casualty |
| Explicit +50 | 250 → 200 → 150 | 1250 → 1200 → 1150 | One actual power-change event per casualty |

Two fresh runs of each case matched every sampled tick hash and event trace.
On the prior parser-corrected baseline, the two genuine casualty tests failed
and four independent controls passed; the scoped power correction passed
24 focused/adjacent tests (801 assertions). The complete before/after trace
digests of healthy evacuation, nonbattery fatal pass-through, ordinary
host damage with no pass-through and ordinary host destruction were identical.
The last two controls intentionally preserve an existing separate health-power
notification problem, rather than claiming it is fixed: a 750 → 690 HP hit
without pass-through left the existing cached base contribution unchanged,
and host destruction retained the existing two final-power notifications
without double subtraction. That world/object health notification path has
not been changed here.

## Separate concrete fired Weapon correction

A trainable ordinary enemy attacker on the same authored pass-through route
independently crashed at the existing target-death experience hook, because
the UC projectile path supplied the weapon's rules declaration where the
normal kill hook consumes the concrete fired `Weapon` instance. The real
battery and nonbattery trainable casualty tests both failed before the
separate correction; a normal lethal direct host attack without pass-through
already passed. The correction supplies the concrete fired object at this
one existing UC route, retaining the separate rules, warhead, source and house
fields. It does not alter damage, targeting, random rolls, experience rates or
normal projectile detonation.

On the corrected local source (tree `ac7190da61cb896228d17b3c03937f389cc2fddb`),
both authored trainable casualty cases now receive the exact same concrete
weapon and warhead that fired, attribute each real paid casualty to the
winning enemy actor/house, and award 75 then 150 total XP, once per kill. Two
fresh cycles match sampled hashes, membership, power and events. The ordinary
lethal direct-attack control retains its exact baseline trace and 200 XP.
All nine actual authored fixture tests passed (773 assertions); 29 adjacent
urban-combat, garrison experience, veterancy and runtime-adapter tests also
passed (123 assertions). These are scoped regression results; they are not
a replacement for a fresh complete integrated source suite, nor evidence of
old occupied-save or native parity, physical LAN or original-content combat.
