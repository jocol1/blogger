# Bom sân quán

An original 13×11 café arena using the user's existing Spin, Smash and Mochi
artwork. Add it from the table lobby. Practice pairs one human with three bots;
table invitations support two to four humans, including duplicate characters.

Move with WASD/arrows or the touch direction pad; Space plants, E uses the skill.
Bombs take 2.2 seconds to explode along cardinal rays. Walls stop fire; crates stop
the current blast and may reveal loot after the fire clears. Fire triggers other
bombs immediately. Simultaneous blasts see the same cover so bomb iteration order
does not let a blast travel through a crate just destroyed by another ray.

Every spawn has two cleared corridors extending beyond the starting blast range.
Players can leave a bomb they stand on but cannot reenter it. Movement has a
server-enforced cell interval and upgrades are capped: three bombs, six range,
110 ms minimum step. The final survivor wins; simultaneous elimination draws.

| Character | Skill | Cooldown |
| --- | --- | --- |
| Spin | Dash up to two open cells in the facing direction; cover and bombs block it | 5 s |
| Smash | Kick an adjacent bomb forward until blocked; ownership and fuse are preserved | 4.2 s |
| Mochi | Block one blast, followed by a short 750 ms escape window; shields do not stack | 8 s |

Loot adds bomb capacity, blast range, speed, or a one-use shield. From 65 seconds,
the outer yard collapses inward every 6.5 seconds. The next ring is warned before
collapse. Shields cannot stop collapse and every round ends within 100 seconds.

The shared fixed-50-ms rules run on the server. Inputs contain a game ID and
monotonic sequence, never trusted positions, damage or winners. Only the current
controller can act. Direction updates repeat every 250 ms and expire after 700 ms;
disconnect clears direction immediately, and absence for 12 seconds eliminates
that player. Reload restores the same match and acknowledged sequence.

10 Hz state updates use the existing independent patches and reliable keyframes.
Ordinary replaceable movement patches may be dropped when congested; bomb, skill,
explosion, loot, elimination and result changes retain normal delivery. Local
movement prediction and a pending bomb indicator give immediate feedback, while
confirmed state alone decides collisions, loot, deaths and winners. Prediction
is capped at 450 ms and never mutates the authoritative snapshot.

Practice records `[tickTime, sequence, type, direction]` for human inputs. The
server reconstructs the seeded arena and bots before accepting a result, rejects
early finishes, ignores supplied scores and records each result once. Practice
ends immediately when the human is eliminated, without a forced spectator wait.

Native checks cover maps, spawn safety, timing, movement, replay, skills, cover,
chain reactions, upgrades, draws, permissions, retries, reconnect and network
patch loss. `tests/browser/tea-bombs.js` operates the real controls, all three
skills, saved practice results, invitations and delayed two-screen play.
