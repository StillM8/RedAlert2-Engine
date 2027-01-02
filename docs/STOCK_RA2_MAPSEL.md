# Mounted stock RA2 single-stage campaign continuation

The installed RA2 campaign map-selection input is `mapsel.ini` (inside the base
local MIX), not one of the previous catalog aliases. The stock training maps
can carry obsolete Basic NextScenario/AltNextScenario filenames. Advancing
using those raw fields alone loses training mission 2 even after a real win.

The matched community YR 1.001 reference, pinned
[`c2166a428ebb1393ed1ec78b404eecdb1d9e803d`](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d),
`scenario.cpp:1210–1255` distinguishes SkipScore and terminal/one-time
conditions, then explicit SkipMapSelect (uses the global alternate flag and
raw scenario fields) from Map_Selection. `mapsel.cpp:101–111,183–215,230–250`
resolves the actual player's side roster and scenario stage, requires a MapVQ
name, then uses that stage's numbered selection label to resolve the next
scenario. `mschoice.cpp:42–78,245–278,340–348` reads the side stage roster and
numbered selections. This is source evidence, not a native RA2 executable
equivalence claim. The original installed RA2 graph has the corresponding
single-selection shape.

The normal GameLoader admits only a local/imported, unmodded built-in RA2
profile, a real base archive mapsel provider, an explicitly recorded offline
solo campaign using the matching mounted raw map digest, a real authored human
and exact resolved GDI/Nod country, explicit nonterminal no SkipMapSelect, and
one unambiguous numbered selection to another mounted same-side root stock
map. The actual campaign loader marks stock maps01/02 as ModPatch/mod,
so the exact observed RA2 profile and sole root archive provenance (not a
generic mod/loose/nested archive) is required for both current and target.
No filename inference, linear roster fallback, multi-choice UI, movie lookup
or invented alternate stage. Actual explicit SkipMapSelect=yes and
unsupported/ambiguous metadata preserve the existing path, as do other game
profiles, loose maps and explicit mods. The existing campaign outcome and
presentation state receive the selected scenario; the native stage route does
not use Global1 to select a raw alternative. The exact mounted mapsel bytes
and version marker enter the existing selected content fingerprint only on
the admitted stock RA2 archive profile; old replays cannot attest that newer
route. All other absent/alternate input identities are unchanged.

The independent authored tests exercise a deliberately nonconsecutive
selection, actual selection-driven scripted victory with Global1 set and
normal next-launch resolver, malformed and ambiguous stages, explicit skip,
terminal/one-time, changed map digest/provider and alternate profiles. No
retail files are bundled. Original campaign completion still requires
separate lawful gameplay for each scenario.
