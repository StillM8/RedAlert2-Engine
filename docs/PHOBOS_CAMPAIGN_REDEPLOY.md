# Phobos v0.4.0.2: initial campaign MCV redeploy option

Pinned [campaign map manual](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/docs/AI-Scripting-and-Mapping.md#mcv-redeploying), [ScenarioExt campaign initialization](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/Scenario/Body.cpp) and [pinned Boolean parser](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Utilities/Parser.h). The native source checks map [Basic].MCVRedeploys, then rule-file [Basic].MCVRedeploys if unset and defaults false. The documentation references multiplayer settings but the pinned implementation specifically reads the second Basic section. This code follows the pinned source. The nullable parser recognizes leading Y/T/1 and N/F/0; other values leave the option unset. This special parser is not used to change other INI Boolean behavior.

Only explicitly selected Phobos campaign creation resolves the option, before merging map into the rule layers. Reusable launch options are copied rather than changed. The existing mcvRepacks field and ordinary movement/pack/morph pipeline handle the resolved setting. Stock and all actual skirmish options are unchanged. No new mutable state or special replacement object behavior is introduced.

Exact B36 baseline: real paid $500 vehicle produces, drives to [20,18] and deploys. Selected map yes and rules Basic yes were ignored, leaving yard immobile. A selected map no incorrectly permitted repack if its previous option was true. Qualified cases now pack the actual paid yard, travel to [24,23] and redeploy, or preserve the same yard ID when forbidden. The ordinary paid unit is actually damaged to 400/500 HP and undergoes two complete subsequent pack/move/redeploy cycles, with purchase value $500, health400 and wallet conserved. Four real authored noncampaign skirmish controls retain the lobby option. Two strict checkpoints are made only on a settled initial construction yard, with both allowed and denied options re-derived from the same authored campaign on cold restore; 540 subsequent actual-order simulation states match.

Action 510 is **separate and unqualified**: the prior parser reported the action number unknown and skipped the trigger. This slice does not implement a runtime toggle, active morph/task checkpoint, exact native build animation/timing, original installed assets or campaigns, or stock-client networking. The offline browser route uses actual game orders and fixture maps, not native UI or owned retail content.

From redalert2:
```sh
bun test src/test/compatibility/PhobosCampaignRedeploy.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-phobos-campaign-redeploy.ts
```
