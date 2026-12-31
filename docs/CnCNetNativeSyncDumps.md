# Inspect native sync diagnostic text locally

This separate **structural diagnostic** reader is not YRRP playback, a native
client, a packet codec, a state-capture adapter, or a simulator parity test.
It does not contact CnCNet, launch an executable, follow paths in the input or
execute recorded commands. It deliberately makes no claim that a particular
native binary version uses these text fields. Its narrowly recognized grammar
is native-sync-dump-structural-1, independent of native replay versions.

All committed fixture text is independently authored with synthetic values.
The fixture is not a native recording, proprietary file, extracted owner's
log, native checksum algorithm or reconstruction of a real match.

## Local read-only commands

```sh
cd redalert2
bun scripts/qualify-cncnet-replay.ts native-sync-dump "PRIVATE_FILE.txt"
bun scripts/qualify-cncnet-replay.ts native-sync-dump-compare "FIRST.txt" "SECOND.txt"
```

The first command prints redacted structure/counts only, exit 0 for the
supported structural grammar. The pair command prints structural diagnostics
and **incomparable** (exit 1), including counts of differing stored CRC values
at corresponding table indices. It does not accept an arbitrary input JSON
claim of independently verified identity. Invalid/unsupported files return
exit 2. No raw lines, values, owner names, file paths from dumps, install
fingerprints, raw CRC words, type labels or private source digests are printed.
All supplied paths come explicitly from the operator; no dump references are
followed. A match on structural counts is not a same-match result.

## Narrow supported structure and explicit limits

- Valid UTF-8 plaintext, LF or CRLF, at most 5 MiB; 16 KiB per line,
  30,000 lines, 10,000 object occurrences and 10,000 separate secondary
  rows, at most 20,000 class CRC rows. Reject invalid encoding, unsafe
  control bytes, oversize, malformed recognized numeric fields and
  duplicates in required single headers or indexed CRC tables.
- Mandatory distinct Version, Internal Version, Build, Frames and Frame
  declarations. Preserve Frames and Frame separately; neither is
  automatically the number or index of actual samples. Recognized Game
  Speed label/value, explicitly named seed, separately labelled random
  scalar and scalar CRC are optional. A random scalar does not become a
  PRNG seed. No table/cursor, map, session or phase is inferred. Declared
  version/build strings are not binary authentication or YRRP support.
- Exactly 256 unique explicit hexadecimal CRC[index] = word entries,
  index domain 0..255. CRC words remain native printed data. No binding
  between these indices and a simulation tick, no inferred rolling
  buffer timing/width/algorithm, and no substitution for native YRRP
  per-frame checksums or the project's own FNV state value.
- Recognize specific decorated class/type CRC section headers and
  explicit Index/CRC columns with bounded numeric rows. End a table at
  the next decorated heading (including unsupported headings), or
  another non-row boundary; reject duplicate indices/known section
  names and malformed numeric rows. Unknown sections do not merge into
  a recognized table. Parsed rows alone do not prove native completeness.
- Recognize object descriptor rows with a printed ordinal, known class,
  raw type index, opaque type label and owner label/optional numeric
  suffix. Preserve separate parser-local occurrences even if their
  printed ordinals repeat. Native ordinals, opaque owner suffixes, and
  group membership are not stable object or house IDs. Unknown formats
  count as unsupported rather than being assigned a guessed type.
- Typed secondary Coord pair, Facing, Mission, Type index/opaque label,
  optional Speed. Unknown additional fields count as unsupported only.
  They remain distinct rows: adjacency in the text does not establish
  a link to a descriptor. Native coordinates, mission numbers, and
  speeds are raw observations, not converted engine values or orders.
  Missing health, economy, target or random-table fields are unavailable,
  never synthesized zero or interpreted from unrelated fields.

## Independent comparison binding (library-only)

compareNativeSyncDumps is deliberately incomparable without an
explicit independent capture verification workflow. The caller must
establish the real common match, exact generated map, effective
setup/content, roster, native binary and phase independently. Each
capture binding includes these matching SHA-256 content identities
and an independent capture-evidence reference; its dump SHA-256 must
match the reader's digest of those exact bounded local bytes. The
source digest is solely a content binding, **not** a simulation hash.
The reader's result is frozen and bound to those exact bytes rather
than accepting arbitrary constructed snapshot records.

Require matching observed version/internal version/build, independently
verified seed, exact Frame and Frames separately, and explicitly verified
same native sample phase. Differing or one-sided speed declarations also
remain incomparable. An explicitly declared seed cannot disagree
with its independent capture binding. A random scalar does not satisfy
this requirement. Missing or mismatching identity/phase/setup metadata
returns incomparable. The module validates the binding shape and its
link to the parsed content, but cannot authenticate a caller's claim
that external verification actually occurred.

Require independent one-to-one owner and object occurrence mappings for
the selected rows; any optional secondary state occurrence must be
independently associated and consistent with the descriptor's type.
Do not match raw ordinal/address or owner suffix, do not assume the
descriptor and secondary arrays align, and never turn grouped duplicate
occurrences into unique entities. Missing coverage/malformed or duplicate
mappings fail closed. Only actual common selected descriptor/secondary
fields can be compared. A same-phase difference identifies the supplied
binding's index and field, not names or raw values. Equal selected data
is still **structural-only**, not full state equality or parity. A speed
field absent on one side is not counted as a common observation. Stored
CRC-ring differences are always structural by index, not mapped ticks
or an independent semantic contradiction.

No real native capture has been qualified by these fixtures. A genuine
subsequent gate needs a consenting owner's separately version-pinned,
same-match, verified same-phase native observations with stable object
and house identities; a missing map/phase/seed or different frame cannot
be fixed by a comparator flag. See [native recording inspection](CnCNetNativeRecordings.md)
for the distinct YRRP path. Neither parser, nor a matched synthetic
snapshot, establishes native RNG, native scheduling, reliable packet
semantics, mixed-client lockstep, RA2/YR simulation parity or CnCNet
crossplay.
