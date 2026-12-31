# Ordinary aircraft queue capacity refund (B108 source-only, unrun)

The existing physical aircraft queue capacity is the current owned helipad
dock total minus existing listed PadAircraft. A field sale, destruction,
capture or actual aircraft change schedules a capacity update at the
existing after-tick boundary. The queue's existing maxSize setter trims
from the tail and may cancel an entire partially paid (or Ready) front if
capacity becomes zero. Unlike normal cancellation and prerequisite
cancellation, this path did not return that front's actual committed bank
debit. The prior actual authored aircraft fixture and physical-cap behavior
are documented in [NPatch F04 aircraft](NPatchExtended169AIPaidAircraftLimit.md).

Keep the exact capacity limit, tail ordering and setter. Capture the front
identity and amount immediately before the setter, and return only committed
credits if that exact front was removed. Do not refund a surviving partially
paid front or duplicate an earlier prerequisite cancellation. No new queue,
payment, replay or save state, or native parity claim. The same existing
capacity callback is shared across profiles; a separate deterministic
marker prevents old/new prepared match identities from being treated as
equivalent and leaves historical literal fingerprints intact.

Four new authored stock fixture cases drive actual paid aircraft, real sell
commands and the normal sale event: one paid aircraft and partially paid
second ticket losing the empty pad; a partially paid front surviving tail
trim; last field removal where prerequisite cancellation already refunded;
and paid replacement field with genuine fresh aircraft queue admission
and committed spending. The sale fixture explicitly authors normal Soylent
100 for the field (cost 200); this is not a synthetic bank grant. Existing
stock/NPatch F04 fixture behavior is retained when the new mode is omitted.
No actual execution is claimed until independent review and scoped runtime
qualification on the exact final tree. No owner data/media or external game
content.
