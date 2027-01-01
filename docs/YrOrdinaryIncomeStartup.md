# Ordinary YR positive neutral-capture income reward

The pinned community matching decompilation of the YR 1.001 retail CD
([c2166a4](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d), target MD5
`937b14db32f07ee47e92a8114ebdbdde`) reports exact matches for
`BuildingClass::Captured` (GAMEMD 0x00448260),
`Grand_Opening` (0x00445F80), and
`Produce_Cash` (0x00458750) in
[its public progress report](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/data/progress.csv).
In the corresponding [source file](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/building.cpp),
ordinary opening primes the periodic timer. The capture startup award
comes from the prior owner's multiplayer-passive status, not from
ordinary combatant ownership or construction.

The old project granted the startup amount to any receiving combatant on
spawn or owner change. A genuine authored paid building with a $40
catalogue price and a $40 positive startup amount was effectively free.
A subsequent genuine engineer capture from a combatant credited another
$40, even though ownership and periodic income already changed normally.

The correction is a distinct mounted-stock YR-only simulation policy
(`yr-ordinary-neutral-income-startup-v1`), for positive integral native
range startup amounts on conventional non-upgrade income hosts.
Construction no longer credits a neutral capture reward, and transfer
from a known non-passive country does not credit it either. Capture
from a multiplayer-passive owner retains the positive bonus. The existing
periodic amount, timer reset, power admission, nonpositive amounts and
upgrade income semantics are unchanged. Unmounted, RA2, MO, named-mod and
alternate runtime profiles retain their prior behavior.

The authored test exercises the actual engineer Capture action and paid
Structures queue/placement, checks observed wallets and ownership, repeats
the recorded actions through the normal replay turn manager, and checks
settled recurring-income checkpoint restoration. A source-matched rule
and authored fixture are evidence for this narrow correction, not a
comparison against an independently executed installed stock game.
