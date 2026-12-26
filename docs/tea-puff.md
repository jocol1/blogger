# Xì hơi đại chiến

Open the game from a café seat. Play against three bots or invite 2–4 players to a shared raft. Each match lasts 60 seconds. In the final 15 seconds the raft radius contracts from 320 to 220.

## Controls and scoring

Aim at a rival with the pointer or drag on the playfield. Hold and release to fire. The bright arrow shows the blast and the blue arrow shows recoil. Left/right rotate the aim, Space charges and E fires the special. The bottom buttons also work with touch. Full power starts at 1.2 seconds. Holding for 1.8 seconds launches the chair in an uncontrolled direction. There is no walk control. Fire away from the center to brake near an edge.

A dunk within 1.8 seconds of another player's hit earns the attacker two points. An unassisted fall costs the swimmer one point. Swimmers return after 1.6 seconds with short protection. Two heavy blows break a chair until the next respawn or repair. A draw across all active seats gives no table win. A partial tie for first gives each leader a win.

- Spin blasts in all directions without recoil.
- Smash pierces the entire raft in one direction with heavy recoil.
- Mochi leaves a trap visible only to its owner in the scene. It expires after 8.2 seconds or triggers once on an opponent.
- Specials recharge in 8.5 seconds.

Roll over a pickup to equip it for the next normal blast. A yam doubles the initial impulse before the speed cap. Chili adds fire and extra force. Cola repeats twice. Garlic stuns. The toilet acts immediately to vent, repair, brake and grant short protection.

## Simulation

The server applies hold, fire, cancel and skill commands in sequence at its own clock. The 20 ms shared rules also drive seeded solo replays. Only the initial and final angles of a charge travel over the connection. Intermediate position packets can be dropped. Confirmed events, phase changes and results are reliable. Disconnection cancels a hold, and a player away for 12 seconds forfeits their seat.

The solo leaderboard score is 100 per net point plus 500 for a win, floored at zero. The server replays the issued seed and the player's action transcript, ignoring claimed scores. Table standings use wins.

Run `node --test tests/tea-puff.test.js` for rules and service tests. The Chrome scenario in `tests/browser/tea-puff.js` runs against the local preview fixture on port 3101.
