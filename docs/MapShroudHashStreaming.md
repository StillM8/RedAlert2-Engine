# Byte-identical map shroud hash streaming

The B48 candidate's existing contested active generated crate test had failed its unchanged explicit 30-second deadline repeatedly during complete serial shards, while isolated runs sometimes passed. The synthetic fixture legitimately advances two independent simulations, compares each observed frame, and restores a checkpoint. To measure rather than guess, a disposable test-only method instrument measured exactly this existing case with its assertions and deadline intact. No instrumentation is shipped.

| Measurement | Exact prior source | Streaming candidate |
|---|---:|---:|
| Contested test execution | 32,361.70 ms (deadline fail) | 9,034.19 ms (pass) |
| Game.getHash (1,037 calls) | 29,252.97 ms | 5,469.44 ms |
| MapShroud.getHash (2,074 calls; included above) | 25,430.24 ms | 471.67 ms |
| Game.update (1,032 calls) | 907.34 ms | 819.86 ms |
| Actual trace samples per run | 514 | 514 |

The baseline completed its synchronous assertions before the test runner reported its timeout. Diagnostic instrumentation additionally hashes the entire original plain result (trace of game hash, crate ids and RNG per tick, checkpoint, pickups, final state and restored result). Both versions produced `fcd8b954e7432506bd0e2288cca3d0f91aac9994061080c6bf6a42039fdfce32` under SHA-256. The fixture did not change.

The hotspot was converting every tile's Uint8 value to a decimal string, encoding it with a new TextEncoder, accumulating bytes, then hashing, every time. The existing FNV-1a input for each tile is still the UTF-8 decimal spelling of that byte, preceded by the four-byte little-endian length; map name, dimensions/padding, original row order, final full-invalidation flag and unsigned result are unchanged. Precompute the 256 possible scalar byte sequences once, stream through those exact bytes using the same low 32 bits of FNV-prime multiplication, and keep the original prefix hashing. No cache of mutable shroud state, no change to checkpoint or local visibility state, no changed profile/version/fingerprint. The new compatibility tests compare the legacy full scalar-array hash directly for every byte value, alternate orders, shape/padding/flag combinations and mutated, checkpoint-restored/adopted live views.

Measured timings describe these isolated synthetic runs, not a platform-wide guarantee. The candidate must still pass the complete unchanged test suite on the exact integrated tree.
