# Shell isolation when switching packages

`redalert2/scripts/check-profile-shell.ts` is a standalone, authored Chromium
regression, not a screenshot or qualification of an installed commercial game.

```sh
cd redalert2
RA2_CHROMIUM=/path/to/chromium bun scripts/check-profile-shell.ts
```

Starting with a disposable browser profile, the gate imports two original tiny
ZIPs using the Mods screen and selects **base → A → B → base → A** using the
real ModSel list and Load button callback. The manager navigates normally.
A fresh document resolves its route, mounts the selected OPFS directory and
constructs the resource cache. The system file chooser alone is substituted in
the import path. The surrounding sidebar's layout, game boot and full shell
are not simulated: a small DOM host holds the real picker and a render probe.

| Selected package | Backdrop SHP / shell palette | Dialog SHP / dialog palette | Optional PCX |
|---|---|---|---|
| Base | base / base | base / base | none |
| A | A's md variant / A | base / A | A |
| B | base, no md variant / B | B / base | none |

The gate matches the resolved file's **complete bytes** against each authored
source for the image and palette separately. It checks the real Home backdrop
filename resolver and lazy decoded resources, the CSS shell converter, and
samples a browser screenshot of the indexed canvas, CSS background, and optional
PCX. Returned base and A crops must exactly equal their earlier screenshots.
In a separate same-document check, unmounting the loose layer then running
`GameRes.refreshShellCss()` must clear the absent CSS assets.

The base MIX names are storage-inventory markers, not a retail installation.
This lane tests original loosely installed artwork, not archive precedence under
deferred MIX loading, full menu geometry or 3D rendering, native fidelity,
or installed RA2/YR/Mental Omega/Reborn. Those require separate gates.

## Verified on final batch 13

Chromium 158.0.8127.0 completed both ZIP imports and all four selection
changes. All 25 screenshot samples matched. The first backdrop / first dialog
pixels (RGB) were respectively 200,12,4 / 4,176,32 in base, 16,20,240 /
240,16,140 in A and 80,168,16 / 20,24,144 in B. B used the base backdrop
and its own palette; its dialog used B’s image and the base palette. The
optional PCX appeared only in A. Both repeated profiles’ full 48×8 crops
matched their earlier PNGs byte-for-byte. The final live CSS invalidation
cleared both properties. Zero uncaught page errors and no external requests.
Omitted optional assets do produce expected engine console messages.

## Served base vs selected local archives

In addition to the local loose mode, run `bun scripts/check-profile-shell.ts --served-mix`.
This variant serves the base inventory and a tiny authored numbered MIX to
the browser, then imports two ZIPs that each contain a different archive
with that **same filename**. A locally selected package takes precedence for
members it supplies; missing members still resolve from the served base.

Before the precedence correction, comparing two HTTP mounts and an explicitly
selected local overlay chose served marker 20 instead of local 30, including
in the deferred-archive path. A nested loose leaf alias had the same problem.
Ordinary reads already treated the served directory as a fallback: the
inconsistency was in how the layered and recursive enumerators ranked it.
The focused gate also keeps the earlier served directory's distinct member
when a newer served mount overrides a collision.

### Served browser comparison

With the uncorrected enumerators, A was selected and its backdrop SHP loaded,
but the served copies of **both palettes** won. The sampled backdrop was RGB
4,8,12 and the dialog 4,176,32. The correct A colors are 16,20,240 and
240,16,140 respectively. A's non-colliding optional PCX still appeared.

With corrected mount ranks, both served-archive and loose-OPFS modes passed
all five selections in Chromium 158.0.8127.0. The browser read the base
archive once per cold document (five reads); all 25 sampled pixels per mode
matched their expected RGB triples. The return crops matched byte-for-byte,
and removing the mounted source and refreshing cleared the absent CSS assets.
Neither run issued external requests or recorded an uncaught page error.
The deferred-activation result above is a separate VFS regression, not a
claim about the exact boot sequence of an installed mod.

## Invalid optional PCX header

The existing optional shell-art loader catches synchronous PCX decode errors
and clears missing CSS assets. The bundled decoder also starts a Promise in
its constructor; invalid PCX magic could reject that Promise unhandled even
if the synchronous decode failure was caught. Check the complete fixed
128-byte header and PCX manufacturer signature before entering the decoder.
This does not change legal PCX encodings, palettes, or transparency rules,
and is not full validation of malformed pixel streams.

Run from `redalert2`:

    bun test src/test/engine/PcxHeader.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/check-profile-shell.ts --malformed-optional
    RA2_CHROMIUM=/path/to/chromium bun scripts/check-profile-shell.ts --served-mix --malformed-optional

The additional mode imports B with a four-byte invalid `cue_i.pcx` while A
supplies a valid icon. On the uncorrected tree, selecting B sampled the
expected other art but emitted an uncaught `Not a PCX File` rejection.
With the correction, both loose-OPFS and same-name served-MIX modes
completed all five selections with the same image/palette owner and 25
pixel checks per mode. B's invalid optional asset was omitted; A retained
its authored RGB 66,55,44 icon. In a separate same-document test, adding
a malformed higher layer over active A clears the previous CSS URL and
removing that layer restores the original valid icon. The normal valid-art
OPFS control completed all five selections as well. All three Chromium
158.0.8127.0 runs had zero uncaught page errors or external requests.
The focused decoder test verifies the ordinary indexed colors and magenta
transparency in an embedded archive view.

This exercises malformed optional authored art in the actual import/picker
and shell conversion paths; not native behavior or installed mod visuals.
