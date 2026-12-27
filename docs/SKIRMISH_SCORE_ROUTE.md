# Ordinary match score route isolation

The stock GameLoader returns no campaign metadata. GameScreen used the
simulation's default campaign-state object anyway and recreated one in its
terminal handler. ScoreScreen then treated a skirmish as a campaign:
Continue after victory took the player to Campaign Selection, and a loss
showed Retry (without a campaign to retry) plus Return.

Only a game actually admitted with campaignMode now captures and merges
campaign state. No simulation, score table result policy, or replay extent
change. The original campaign state and terminal route remain intact.

The standalone browser reproduction calls the shipped SkirmishScreen
start handler, RootController, GameScreen entry and actual simulation
end handler, then real ScoreScreen/ScoreTable with a DOM shell. Flat
authored terrain and loading presentation are adapted. Stock units are
destroyed with a valid opponent through the real game destruction API;
the actual game tick determines defeat. The existing authored campaign
fixture drives genuine win/loss triggers and the same terminal screen
handler. The score sidebar callback is exercised by a DOM button click.
The older public beta's scripted DestroyAll adapter supplies an
incompatible attacker record to its AI event API; the fixture does not
patch or conceal that independent engine defect.

Run from redalert2/:
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-skirmish-score-route.ts`.
No retail assets, audio, native or live transport are needed. This
standalone gate is about score routing, not later terminal replay
qualification.
