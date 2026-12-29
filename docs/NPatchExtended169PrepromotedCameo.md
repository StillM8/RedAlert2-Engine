# NPatch Extended #169 B82: pre-promoted unit cameos

LH_Mouse's [#169 manual, section 3 item 82](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes using the alternate cameo for unit types that start veteran. This proof concerns ordinary land vehicle and infantry country grants and actual paid production, not item 83's naval case.

Each profile's independently authored country lists two types of each category, one trainable and one explicitly untrainable. Six actual paid factory deliveries (450 credits total) prove their initial ranks: listed trainable land vehicle/infantry begin veteran, unlisted ordinary types begin rookie, and listed `Trainable=no` types remain rookie. The real CombatantSidebarModel and SidebarCard already select the correct alternate frames for genuinely promoted units on the B60 baseline. The adjacent disagreement is that the two listed but untrainable types also receive alternate frames. The final baseline red cases fail on that icon mismatch after production rank, price, and real event assertions; both stock cases pass.

The candidate narrowly prevents that false-positive in the Extended #169 nonnaval, non-aircraft infantry/vehicle sidebar path. The production rule is unchanged: a unit that cannot become veteran does not falsely display the pre-promoted icon. Other profiles, categories, the existing PCX/legacy resolution, explicit alternate art and authored rules remain unchanged. This is an engine/sidebar consistency correction rather than a claim about native treatment of contradictory country/type tags.

A real hostile spy order also reaches a land war factory and grants land-factory veteran production. The actual BuildingInfiltration event triggers a sidebar rebuild, and the previously unlisted trainable vehicle now emerges veteran and uses its alternate icon. Infantry and untrainable ranks do not change. Repeated rebuilding at each completed production leaves the same correct frame decision and does not alter the world hash. The browser runs all four stock/#169 × country/infiltration scenarios, making 24 paid units; every selected cameo frame is validated through an actual UiObjectSprite/ShpBuilder mesh using twelve independently generated, uniquely colored 60×48 SHP frames and palette. No retail art, protected audio, or external resource is fetched.

From `redalert2`:

- `bun test src/test/game/NpatchPrepromotedCameo.test.ts src/test/compatibility/AresCameoSelection.test.ts src/test/compatibility/AresCameoPalettes.test.ts src/test/compatibility/AresPcxCameos.test.ts src/test/compatibility/PhobosCameoPriority.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-prepromoted-cameo.ts`

Naval infiltration behavior (B83), case-insensitive country-name disagreements, Ares academy-specific icon policy, other rank sources and native visual parity are outside this narrow proof. No gameplay, simulation fingerprint, checkpoint or profile marker is changed.
