# NPatch Extended #169: special building categories for the skirmish AI

Source: [LH_Mouse's version-labelled #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), revised 2010-12-30, section 2 entry 13. The selector on a building chooses one of three special General-table categories, in place of automatic detection such as power production; the table column depends on AI difficulty.

Only the declared #169 profile reads the three triplets. A zero weight is valid; an unsupported selector, unknown difficulty or malformed/missing selected triplet falls back to the officer's existing category for that building. The ordinary offensive officer keeps normal visibility, charge, queue, and decision cadence. The override changes the category in its existing cost/cluster model; within a cluster a special candidate competes with the incumbent's actual weighted value. Ordinary stock-only comparisons retain their established ordering. An explicit Ares target planner remains separately scoped.

In the authored map, two equal-cost enemy buildings compete: a power producer and a guard structure. On stock settings the officer launches the charged storm at the power producer. With the medium-difficulty special table it instead chooses the guard: the queued action targets the new cell, the later impact lands there, and only the selected building loses health (1000 → 969). All three table slots and difficulty columns, shared and separate clusters, literal zero, unsupported selectors and invalid triplets are covered. Explicitly malformed data fallback is an engine policy, not a claim about old native error handling.

    cd redalert2
    bun test src/test/game/NpatchExtended169AiSpecialTargeting.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-ai-special-target.ts

The browser gate runs thirteen generated skirmishes in Chromium using ordinary game/AI APIs; the test button starts the actual officer, not a replacement scorer. The map and rules are authored fixtures; no native #169 binary, commercial assets, full-match AI scheduler, original tile ranking or original-client interoperability has been certified.
