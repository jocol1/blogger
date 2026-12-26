# Shared game networking

`public/tea/network.js` is shared by the Node server and browser. A reliable full
snapshot establishes a base. Each patch describes the difference from that base,
not from the previous patch. The sender sends a new full snapshot at least every
second **while state changes**, on status changes, or when a patch would be larger.
The receiver rejects unknown bases; each game's existing version check rejects
older reconstructed states. Bases are isolated by game, reset on reconnect, and
server caches use weak references to the existing game lifetime.

Arcade games and brawl use patches. Only downhill's replaceable intermediate
snapshots are volatile; full frames, results, attacks and other arcade patches use
normal delivery. Downhill steering and tofu position updates are volatile upstream.
Downhill repeats the current direction (including neutral) every 250 ms; tofu
already repeats position at least every 500 ms. Catch, cut, skill and throw commands
keep normal delivery. Existing server validation and game simulation are unchanged.

Stones omits the trajectory points on the socket wire. The browser reconstructs
them using the shared fixed-step rules and the shot's original side, wind, angle,
power and skill. Server HP, impact and winner remain authoritative. HTTP and
reconnect snapshots retain their complete representation.

The browser advertises `auth.teaNetwork: 1`. Tables with a connected older page
continue to use complete snapshots, including complete stones trajectories.
Refresh those pages to enable the smaller protocol. No persisted format changes.

## Repeatable checks

Run `node tests/bench/tea-network.cjs` from the repository root. The fixed seed,
eight UUID players (two for stones/brawl), clock and input sequence produce the
same logical states on both sides of the comparison. Counts are JSON application
bytes for one receiving connection, excluding Socket.IO, TCP and asset downloads.

| Workload | Full snapshots | Optimized | Reduction |
| --- | ---: | ---: | ---: |
| Downhill, up to 30 s without steering, 167 updates | 394,161 B | 118,161 B | 70.0% |
| Stones arena, selection and up to 10 throws (until game ends) | 40,554 B | 11,821 B | 70.9% |
| Brawl, 20 s moving, 400 updates | 345,929 B | 97,995 B | 71.7% |

The idle nuts, chopsticks and tofu samples have few updates and show no byte
reduction; they are correctness samples, not evidence of gains in active play.

`node --test tests/tea-network.test.js` checks exact reconstruction, base isolation,
reconnect, mixed client versions, complete results, and a deterministic downhill
link simulation: 8,000 B/s, 150–190 ms one-way delay, one in seven intermediate
updates omitted. It checks correctness and bounded backlog, not real Wi-Fi radio
behavior or a whole-page bandwidth guarantee. Existing browser controls checks
also cover two real screens with 250–300 ms each-way WebSocket delays.

Card games, chess, lift rules, scoring and network grace windows are unchanged.
Complete disconnections still require reconnecting; this work cannot remove
physical network latency.
