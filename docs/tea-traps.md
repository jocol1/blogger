# Xây đường hại bạn

Original café build-and-race game using the user's Spin, Smash and Mochi artwork.
Open it from the table lobby. Practice includes one human and three deterministic
bots; invitations admit two to four humans. Duplicate characters are allowed.

## Match loop

Five rounds share one persistent course. Each round gives each player a seeded
three-piece draft: bridge, spikes/saw, and crate/spring. Place one item or pass
within 15 seconds. Once everyone has placed/passed, or time runs out, a three-second
countdown starts a 25-second race. A four-second recap precedes the next draft.
Bots build automatically. In practice, the race ends once the human finishes or
is eliminated, avoiding a forced spectator wait.

Each cell snaps to 32 world pixels. Start and finish zones are protected. Objects
cannot overlap fixed ground, occupied cells or existing physical pieces. Bridges
span two cells; spikes and springs require support. Crates and bridges are solid;
spikes and saws eliminate on contact; landing on a spring bounces automatically.
Objects persist between rounds, including breaks made by Smash. A broken piece
does not occupy its original build cells, allowing replacement later.

Move with A/D or arrows, Space/W/up to jump, E for the character skill. Touch
buttons are also provided. In build mode select with 1/2/3, move the cursor with
arrows and use Enter to place, or tap a valid cell. Jump buffering and 100 ms of
coyote time support slightly early/late jump presses.

| Character | Skill | Limit |
| --- | --- | --- |
| Spin | Horizontal dash in the facing direction; solids and hazards still matter | 4-second cooldown |
| Smash | Break one wooden bridge/crate directly ahead, including another player's | 5-second cooldown; fixed ground cannot be broken |
| Mochi | A second jump while airborne | Once per jump; landing restores it |

## Points

Finish for 3 points, plus 1 for first place. A placed hazard eliminating another
player earns its owner 1 point, including if the owner has already been eliminated.
Self traps earn nothing. If everyone finishes, each receives just 1 finish point
and no first-place bonus. Each round is scored exactly once. Highest total after
five rounds wins; positive-score ties share first place and zero-score matches draw.
Practice scores are replayed from issued seed, character and timed human inputs;
submitted points and winners are not trusted.

## Network and validation

The server runs the shared 20 ms simulation 350 ms behind wall time. Race inputs
carry bounded tick times and monotonic per-player sequences; this input window
lets delayed jump commands arrive before their simulation step. Build actions
are validated immediately. Round identifiers prevent delayed commands from being
reused in the next round. Input rate limits and current-controller checks remain
in the arcade service. Direction repeats every 200 ms and expires after 700 ms.

Snapshots use independent patches at up to 10 Hz and reliable full keyframes.
Replaceable motion can be volatile; construction, breaks, eliminations, phase
changes and results retain normal delivery. Wire poses are rounded to 0.01 pixel,
while server physics retains full precision. Local prediction is capped at 650 ms
and only affects the local pose, never server geometry, deaths, points or winners.

Disconnect stops horizontal movement and cancels queued commands while preserving
their sequence acknowledgement. Reload restores the same match. Absence for 12
seconds removes that participant; the last remaining participant wins a forfeited
table match. Server restart cancels without awarding a free win.

Checks: `tests/tea-traps.test.js` covers placement, timing, physics, skills, scoring,
deterministic replay, controller ownership, queues, reconnect and patch loss.
`tests/browser/tea-traps.js` operates real build/race controls, all skills, a complete
five-round practice result, invitations, touch input, delayed table play and reload.
