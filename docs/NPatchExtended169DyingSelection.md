# NPatch Extended #169: selecting dying infantry (B46)

The [author's #169 manual, §3 item 46](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) limits the selection fix to dying or crashing infantry. The later #171 note **separately** extends it to a crashing helicopter; that later change is not enabled in #169.

On the Batch 37 baseline a selected jumpjet infantry hit by a lethal shot was absent from the filtered live-unit list, but still had a selected badge, a saved selected ID and control-group membership. Clicking the falling object replaced a healthy selection, and a serialized selection retained the falling ID internally. Filtering only the displayed list did not enforce the rule.

For the explicit #169 edition, a lethal combat crash drops the infantry's existing selection and control-group membership immediately. The pointer, bulk/toggle selection handler, control-group/model addition and decoded player selection refuse a dying infantry identity. Selection eligibility reads the object's actual crash, destruction or disposal lifecycle, not a damage threshold. Healthy or injured living infantry are unaffected, as are the other object classes and the default profile. No crash motion, impact effect or damage amount is changed.

The synthetic two-house test (`redalert2/src/test/game/NpatchDyingSelection.test.ts`) uses normal movement to fly a renamed jumpjet infantry. A player-issued hostile attack strikes it at altitude. The test checks the immediate loss of the badge and the selected checkpoint ID, attempts to reselect via click/toggle/recall, selection commands decoded both before and after the hit, and a stale click after impact. The original attacker still receives the single destruction event and a nearby fixture consumes exactly one impact. Nonlethal damage, a vehicle with the same locomotor and the unprofiled infantry retain the baseline behavior.

No native client, retail sprite picking, ground death animation timing or restoring an active crash is qualified by this test. The serialized selection check uses the real action codec in process, not an external network peer. No original game files were needed.
