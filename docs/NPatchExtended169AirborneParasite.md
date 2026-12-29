# NPatch Extended #169: fatal airborne parasite ejection (B26)

[The author's #169 manual, 30 December 2010, section 3 item 26](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes a Terror Drone infecting a helicopter while landed, the host taking off and being destroyed, and the parasite incorrectly appearing on the ground. The author explicitly says it should fall to the ground and be destroyed on impact.

The existing engine already supports actual landed aircraft infestation, subsequent flight, and fatal parasite-caused damage. But the parasite's lethal tick invokes the ordinary egress routine on a crashing host, using a neighboring ground tile and setting elevation to zero. The bounded #169 branch intercepts **only** that fatal damage tick before ordinary parasite eviction. A live nonorganic ordinary drive-locomotor vehicle parasite genuinely held in limbo by the crashing, landable, airport-independent aircraft is returned to the aircraft's actual cell at its exact current absolute elevation. This initial case is flat ground without bridges, not airport-bound, missile/spawned or other aircraft classes, with a finite positive magnitude of authored global NoParachuteMaxFallRate and no distinct Ares no-parachute rate override. The scoped fall does not grant a canopy or surviving ground order. It begins a running, noncancellable deterministic vertical task, descends without a teleport or horizontal movement and destroys the parasite on actual contact with the ground, without inventing a killer or an extra combat-damage event. The host continues its own crash and ordinary original kill attribution.

Stock, other egress paths (ordinary healing, teleport, suppression, external lethal hit, ground host death), organic parasites, other locomotors, water and bridges are not changed. The distinct falling task is included in the existing unit-order hash with its rate and flags. No task factory or general limbo decoder is added: the actual active fall's strict unit-order restore refuses without mutating its state. General mid-flight cold restore remains explicitly unqualified. This is a gameplay change specific to #169; integration requires the corresponding profile/simulation fingerprint change.

## Real gameplay red and continuation

Frozen B47 source `a62d31ff025a84fea518ebceb476ab5ec01139d1`, tree `0bdebe17454904b0820f0f5267e4923f8db19967`. Synthetic authored GameFactory match, real parasite weapon/limbo launch and ordinary serialized aircraft move orders, no injected infestation, altitude, HP, crash or death. The projectile fires tick 11, real infestation exists tick 12, aircraft reaches altitude 400 tick 26. Ordinary actual 25-damage parasite ticks occur at 12, 72, 132 and 192. The last causes the real crash. The unchanged source's spawn event at tick 192 reports host altitude 400 and parasite altitude 0, the parasite immediately occupying adjacent cell (25,25) and surviving; both stock and ground-control paths define the unchanged behavior. On identical final tests, the baseline passed two groups and failed the two airborne-fall groups.

| Phase | Tick | Candidate |
|---|---:|---|
| initial | 5 | game hash 2536924586 |
| actual infestation | 12 | host 5, parasite 3 held; hash 4065102022 |
| ordinary takeoff | 26 | altitude 400, host HP75, hash 2422918891 |
| actual fatal damage/ejection | 192 (spawn event) | host and parasite both altitude400, same cell (24,24), actual reciprocal relation cleared |
| start sampled fall | 193 | hash 1900530972, live visible parasite, own distinct running task |
| host's actual ground impact/death | 206 | credited to actual parasite 3, no second death |
| parasite ground contact | 217 | altitude zero, own ground crash death, no fabricated killer |
| final sample | 218 | hash 2112544718, Blue one kill/one loss, Amber zero kills/one loss |

The complete sampled trajectory has 26 heights (400,384,...,16,0), all in the same cell. Real player Move and Stop attempts during the fall don't alter that trajectory or prevent terminal death. Both stock and ground ejection controls preserve the parasite's life; an independently authored real external lethal shot retains previous suppression. No canopy or restored controller/parasite links. Strict task restore of this exact actual live ordered graph explicitly rejects the new unregistered task before mutating the order state.

```sh
cd redalert2
bun test --timeout 60000 src/test/game/NpatchAirborneParasite.test.ts src/test/game/NpatchFallImpact.test.ts src/test/compatibility/PhobosParasiteRemoval.test.ts src/test/game/NpatchSquidDefeatRelease.test.ts
bun run typecheck:entry
bun run typecheck:e2e
bun scripts/qualify-npatch-airborne-parasite.ts
```

Exact native fall acceleration, pixels, original asset/cargo variants, organic or custom fall-rate parasites, arbitrary terrain and bridge paths and active airborne save restoration are not certified. No commercial game assets or executables were used.
