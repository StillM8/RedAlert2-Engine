# B88 stock sidebar presentation candidate (source-only, unqualified)

Base: B87r1 `f3e088e216157a7e02d1ed7dc343819b6dc7d844`, tree `a9a6af133209565157e7ff27cfc5da5147dc6fd3`.

Four independent defects in the existing retail-style sidebar presentation, with no new art, rules, command semantics, simulation state, save, replay, LAN, bot or profile-marker changes:

- Reused slot hitboxes previously stayed present when a tab shrank, while the name/cost tooltip and hover outline were left untouched. The outline also depended solely on pointer movement; availability could change beneath a stationary pointer. Preserve the real slot and all existing item actions, clear empty tooltip text, and refresh positional outline from the current item and visible state. Hide clears hover; showing does not resurrect stale outline.
- TooltipHandler previously keyed solely by the UI object identity, so a visible tooltip could keep obsolete content while that same object was reused, hidden or detached. Re-evaluate UI text/attachment/ancestor visibility, dispose stale tooltip, and require the ordinary existing mouse dwell again for changed content. Touch remains suppressed; entity/world tooltip behavior is not changed.
- SidebarIconButton previously presented the momentary enabled art on release even if the button became disabled while held. Restore the current base frame, and only use primary press/release for pressed feedback. Toggle state, action eligibility, image offsets and existing touch-end/cancel cleanup remain intact.
- SidebarMenu formerly allocated an untracked document release callback for every mouse-down, which could survive menu destruction and mutate the disposed sprite. Track the exact held button release callback, remove on primary release or disposal, leave unrelated callbacks untouched, and avoid non-primary or repeated synthetic pressed art. Existing React MenuButton disabled/action rules and layout remain unchanged.

Scoped authored tests (11):
- SidebarSlotContentLifecycle (3)
- SidebarTooltipRefresh (3)
- SidebarIconFeedback (3)
- SidebarMenuFeedback (2)

All use actual production methods with device/render probes; no retail art, music, browser or gameplay claim. Source review, exact red/green scoped runtime and actual browser interaction qualification remain required. The stock scroll boundary scold cue is deliberately unchanged because existing CombatantUi explicitly emits it for no-op scroll.
