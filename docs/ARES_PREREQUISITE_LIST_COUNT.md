# Ordinary Ares prerequisite count authority and sparse parsing

Status: isolated source-only B90 candidate; **all new tests UNRUN**. Base
`eb93ac254880810ca8a62db83a67d202d9f79ba0` /
`caa6751b3f62c928cb7af3255663241965fd342f`.

## Reference and actual source gap

- [Ares 3.0 manual, prerequisite lists](
  https://github.com/Ares-Developers/Ares-docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/prerequisites.txt),
  blob `90b65929880db4fd7dd1b93e4206d938be90014c`: `Prerequisite.Lists`
  declares the number of additional prerequisite lists. The base list remains
  list zero; numbered extra lists are capped by the declared count and each
  complete list is an alternative. List0 overrides the original list.
- [Antares source](
  https://github.com/Phobos-developers/Antares/blob/419626d27878b051dbbd762e28b3e894c7c48dee/src/Ext/TechnoType/Body.cpp),
  blob `dea27a4d94762ff24c85fbb8c1ac796307942d68`: the native type loader
  reads the explicit extra count, resizes its list vector to that count plus
  one, then parses only those numbered positions. An authored later lower
  count discards the higher earlier alternatives.

The engine previously computed the largest of the declared count and every
raw numbered key and iterated every integer up to it. Consequently a generic
later map/profile rules layer lowering a valid declared count could leave a
stale earlier `Prerequisite.List2` in the effective merged section and
incorrectly offer a unit to the player who owns only that stale permit. An
explicit zero also did not deactivate extra alternatives. In addition even
one very high sparse index or count could make mod rules parsing visit a huge
number of absent tags before the playable match could start. These are
specific read-only source findings, not an observed installed-mod crash.

## Narrow correction

`Rules` passes its actual ordinary edition predicate (neither NPatch nor
Phobos) through the two existing ObjectRulesFactory paths before TechnoRules'
base constructor parses data. Only that ordinary profile, a real
non-inherited IniSection, and an explicitly authored valid decimal
nonnegative signed-32-bit count gain the authoritative maximum, including
zero. A base list is still always available for evaluation and a legitimate
same-layer positive list can still satisfy availability. No change to actual
Production queue/factory/credit/admission logic, negative prerequisites,
theater, numbered stolen technology, factory ownership, Secret Lab,
reverse-engineering or build limits.

For real enumerable non-inherited INIs, enumerate canonical positive decimal
numbered keys, ascending by safe integer index, rather than the intervening
absent indexes. Recheck the original section accessor and use the unchanged
ordinary normalization for each present key. This preserves finite legacy
semantics when count is absent, malformed, or another edition is selected,
including case-insensitive name lookup, explicitly empty present lists and
noncanonical leading-zero tags. A missing numbered entry does not synthesize
an empty always-satisfied alternative, just as in the previous implementation.
Safe canonical sparse indices are evaluated in the same order, not dropped
due to an arbitrary new density limit. Values outside the exact signed count
form are held to legacy inference rather than creating a new interpretation.

Sections with authored inheritance and non-IniSection structural adapters
retain the previous accessor path, since their resolvable keys can be absent
from the raw own map. The sparse-resource guarantee is deliberately **not**
claimed for these held paths; there is no broad Phobos inheritance change.
Native behavior for a giant or malformed native configuration is not claimed.

This changes deterministic ordinary production admission whenever the
explicit count deactivates stale tags. The integrator should add a new global
simulation marker, proposed `|ares-ordinary-prerequisite-list-count-v1`
after the B89 crush marker, with old/current/omission identity tests.
No new persistent state shape or marker edit is in this isolated lane.

## Planned authored evidence (unrun)

`redalert2/src/test/game/AresPrerequisiteListCountScenario.test.ts` registers
21 actual authored gameplay cases and 3 production parser/source controls
(24 tests total). The actual GameFactory ordinary world builds a fictional
20-credit infantry unit through normal ActionsApi production queue and real
solo ticks, observing effective parsed lists, production availability,
actual queue/creation, paid credits and deterministic hash. Every denied
case still makes the real purchase attempt. Cases include:

- Base count 2, later map count 1/0, retained valid list, replacement list,
  list zero and base path.
- Missing holes, explicit empty, case/canonical keys, huge finite sparse
  index within/beyond ordinary cap, no-count, malformed and array count
  legacy compatibility.
- Negative/theater/stolen-tech guards and three other-edition held controls.
- Ordinary/legacy sparse ordering, actual deliberately held inherited
  section and structural adapter accessor controls.

The source-only scope uses wholly fictional authored data, no native,
owner, asset, soundtrack or external play. The giant sparse tests must not
be executed on the pre-correction implementation (static source establishes
its linear loop); run only the corrected scoped fixture after separate
authorization. Any actual failure/compiler discrepancy is a HOLD rather
than a reason to weaken expectations. No tests, compiler, build, browser
session, package or public write executed in this isolated lane.
