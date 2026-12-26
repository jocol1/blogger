# Mưa trân châu

Open the game from a seat in the café. Play solo for a personal best or invite 2–4 players to share a rack. Each of five rounds has a different layout. Point and release to fire, or select a hero with 1–3, adjust with ↑/↓ (Shift for fine adjustments) and press Space. Each hero has two uses per game.

- Spin fires a fan of three bouncing balls.
- Smash pierces two targets and bounces on the third, repeating that pattern.
- Mochi pulls in up to three nearby targets per direct hit.

Red targets burst in a 97-unit radius. Green ones split into two extra balls, capped at six extras per player. Bursts can trigger other bursts and splits. Each pearl scores once for its first hit. Gold stars start at 100 points, all others at 10. Every eight pops raise the multiplier for the following hits up to ×5. The multiplier resets each round.

## Synchronization

The server accepts one angle in tenths of a degree and one available hero per player and round. It hides angles until everyone locks in or 12 seconds elapse. Missing players skip the shot. Starting lanes rotate with the rack. Everyone fires in the same simulation, including opponents who picked the same hero.

The server sends the rack seed, shots and deadline at launch. Each screen advances the shared rules in 10 ms steps, including after reconnect. Flight lasts 3400 ms, with another 850 ms for cascading effects and tallying. No continuous position stream is required. The server calculates the totals independently and publishes the next rack or the winners. Positive ties share a win. A disconnected seat has 15 seconds to return.

Solo uses the same rules without the aim deadline. The server replays five shots from the issued seed and ignores client scores.

## Checks

- `node --test tests/tea-pearls.test.js` exercises deterministic playback, specials, scoring, turn limits, invitations, reconnect and forfeits.
- `tests/browser/tea-pearls.js` uses the local preview fixture and Chrome to exercise the small-screen controls, solo scoring and two-player touch play with simulated WebSocket latency.
