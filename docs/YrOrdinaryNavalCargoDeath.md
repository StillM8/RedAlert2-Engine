# Ordinary YR naval transport passenger loss on impassable water

This is one bounded stock YR gameplay correction, not native executable timing or full transport parity.

Reference: the public community-matched YR 1.001 source at
`gibbo101/ra2-decomp@c2166a428ebb1393ed1ec78b404eecdb1d9e803d`.

* `src/unit.cpp:955–1034`: on a non-crashable unit's destruction, each
  ordinary passenger is removed from Cargo. Native checks the **carrier's
  current cell** with the passenger's `Can_Enter_Cell`; only a permissible
  move result, nonforced/nonfall-exploding destruction and a successful
  Unlimbo at that cell can release this passenger. Otherwise native records
  its kill and deletes it. The separate sinking and falling branches are
  not implemented or modified by this correction.
* `src/infantry.cpp:1674–1676`: non-tethered, nonbridge infantry cannot
  enter a cell where its terrain speed cost is zero.
* `src/infantry.cpp:882–898`, `src/foot.cpp:2699–2723`,
  `src/radio.cpp:134–139`, `src/techno.cpp:1008–1013`: ordinary entry
  attaches a passenger after actual Limbo; Limbo closes radio links and an
  OVER_OUT clears tethering. This is not a still-approaching passenger.
* `src/object.cpp:244–253`: native falling/explosion is a separate dynamic
  state, not inferred from the INI type's Explodes flag.

The preceding engine searched a ring of neighboring cells for cargo
survivors. In an authored harbor, a conventional paid $150 Hover transport
was actually delivered, a passenger actually entered, and an ordinary
hostile patrol hit the transport for 300 damage on flat water at (31,24).
Its own cell's explicit `Water / Foot=0%` is impassable. The old fallback
incorrectly respawned the same 50-HP infantry on adjacent land (32,23),
then scattered it. With the correction that passenger dies once, credited
to the actual killer, and is removed from its owner's authoritative roster
without ejection. Native does not condition this rule on purchase origin;
the actual paid scenario proves normal factory play, and an actual
ordinary preplaced carrier demonstrates the same current-cell criterion.

Admission is deliberately narrow: mounted stock YR legacy engineer policy
with no mod runtime, genuine unmodified ordinary hostile primary projectile
and zero spread, normal nonforced lethal damage; an authoritative, ordinary
non-crashable, non-falling and nonexploding nonsinker naval Hover/Amphibious
carrier on one flat water cell, no bridge or other occupant, low ordinary
hover elevation; canonical explicit zero foot terrain cost and resolved
impassability; exactly one settled same-owner ordinary Foot/Infantry body
in the carrier's live hold, no queued or second holder or exceptional
effects; any explicitly registered Ares passenger metadata on the carrier
or the cargo, including non-global initial payload or capacity overrides,
is held. Price is not used as an origin proxy. The existing attributed
passenger destruction path is reused, without a new counter, hold schema,
save field, lifecycle, random draw or altered general survivor placement.

Normal land release, deep-water death, ordinary unloading, forced
destruction, malformed water input, explicit survivor rule, multiple
passengers, special infantry, explicit Ares passenger metadata and alternate profiles retain their previous
paths. Existing save/replay policy and active unsupported movement
checkpoint refusal remain strict. The independently versioned
`yr-ordinary-naval-own-cell-cargo-death-v1` content marker prevents mixing
old/new selected simulation identities.

The authored tests exercise real paid production, normal manual boarding
and movement, genuine hostile combat and attribution, actual ordinary
manual unloading, independently replayed actions/checkpoints, and held
profiles. The mounted browser gate uses a private authored terrain/render
seam and normal production GameLoader, GameScreen, save and replay
admission, no original game data or audio; no native game execution,
CnCNet crossplay, physical-device multiplayer, or complete native timing
is asserted by this source-only correction.
