# Ném đá: arena redesign

The agreed scope is to rework Ném đá first, retaining Spin, Smash, Mochi and
mouse/touch hold-to-charge controls. The previous full landing preview and fixed
positions made the main choice too repetitive. This version adds a decision before
each throw without requiring fast defensive reactions over a slow connection.

- Step left or right once on your own turn (A/D or buttons). Positions are bounded
  to each player's yard and affect launch, collisions and subsequent aiming.
- Raise a shield for 20 energy (E or button). It blocks half of the next attack,
  then expires even if the opponent misses. Moving and shielding are both optional.
- Start with 45 energy. Normal throws earn 18; a hit earns another 12 and taking a
  hit earns 10. Releasing at 68–78% power earns 6 extra. Energy is capped at 100.
- Skills cost 30 and ultimates cost 75. Their existing character-specific flight
  and explosion behavior is retained. Arena mode uses energy instead of cooldowns.
- Cover has 75 HP and a seeded height. Normal, special and ultimate wall impacts
  remove 25, 32 and 45 HP. Once destroyed it stops blocking projectiles.
- A visible supply can be hit along the trajectory without stopping the projectile:
  tea restores 16 HP, a charge gives 25 energy, pepper adds 10 damage to the next
  throw. A replacement can spawn every three turns once the previous one is gone.
- Consecutive hits add 3 damage per prior hit, capped at 9. From turn 12, damage
  increases by 2 per turn, capped at 16. A match ends after 24 throws at the latest;
  the player with more HP wins. Multiplayer aiming has a 15-second deadline.
- A partial arc helps estimate a throw. It no longer displays the exact landing
  or marks a guaranteed hit green. The power gauge highlights its bonus zone.
- Direct impacts use separate, mirrored head, torso, arm and leg regions aligned
  to each character's idle artwork (including the shorter Mochi). Multipliers are
  1.5, 1, 0.75 and 0.6, giving an unmodified normal stone 30/20/15/12 damage.
  Apply the multiplier to base damage plus combo/pepper/sudden-death bonuses,
  round once, then apply the shield. A direct explosive hit uses its struck region;
  other victims take splash damage without a headshot multiplier. Labels and
  floating damage distinguish the region from splash. Accessories and empty space
  do not count as a body part; throwing cannot hit the launcher's starting region
  until the projectile has first left it.

Damage, supplies, shield, position and energy are authoritative on the server.
Moving after launch is deliberately unavailable: latency cannot turn an already
resolved hit into a different result. Failed/stale/out-of-turn actions are rejected.
The shot stores its original scene and HP so compact networking can reconstruct
the correct pre-impact trajectory, wall and health display after a move or hit.

The new browser requests solo version 2 and advertises `auth.teaStones: 2` for
table games. A table with an older client starts with legacy rules; an old solo
request without a version also retains legacy rules. Refreshing enables the arena.
The version-2 transcript stores
`[angle, power, skill, stepDirection, usedShield]` per human throw; the server
replays both players, including deterministic bot movement and aim imperfections.
Existing version 1 transcripts and cooldown rules remain replayable. Client-provided
scores and versions do not override the issued run's rules.

Verification: native tests cover action permissions, energy budgets, one-use
shield, destruction, every supply, combo, sudden death and exact solo replay.
`tests/browser/tea-stones-controls.js` exercises real mouse, keyboard and touch,
the small landscape layout, cancellation, charging, energy unlocks, and two table
screens with 250 ms each-way WebSocket delays. `tea-stones.js` covers a complete
solo result saved by the server and multiplayer result on departure. These checks
establish behavior; enjoyment still needs feedback from actual play.
