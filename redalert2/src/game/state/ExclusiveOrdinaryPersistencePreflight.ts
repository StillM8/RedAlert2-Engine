import {offersPlayerNeutralGarrison,requirePlayerNeutralGarrisonWitness} from "./PlayerNeutralGroundGarrisonPreflight";
import {offersOrdinaryPaidOreGather,requireOrdinaryPaidOreGatherWitness} from "./OrdinaryPaidOreGatherPreflight";
import {readPlayerNeutralGarrisonOwnData} from "./PlayerNeutralGarrisonWireEquality";
import {offersEasyNeutralGarrison,requireEasyNeutralGarrisonWitness} from "./OrdinaryEasyNeutralGarrisonPreflight";

// Individually replay-backed codecs are not a combined active-task codec.
// A genuine parent and child count as one kind, never two. A suspicious
// accessor is not proof of either kind; the existing lane guards still
// independently refuse it. No arbitrary string search or serializer call.
const competing=()=>Error("Cannot restore competing ordinary neutral garrison and initial paid ore gather checkpoint kinds");
const competingEasy=()=>Error("Cannot restore competing ordinary Easy neutral garrison and another ordinary persistence checkpoint kind");
function assertExclusiveOffers(world:unknown):void{
    const human=offersPlayerNeutralGarrison(world,true),paid=offersOrdinaryPaidOreGather(world,true);
    if(human&&paid)throw competing();
    if((human||paid)&&offersEasyNeutralGarrison(world,true))throw competingEasy();
}
/** Before the three ordinary manager offered-history guards or legacy nested
 * reads. Read the outer field using the existing descriptor-safe contract. */
export function guardExclusiveOrdinaryPersistenceOffer(container:unknown):void{
    assertExclusiveOffers(readPlayerNeutralGarrisonOwnData(container,"worldState"));
}
/** Strict direct world/extension restore before the structural parser.
 * Missing/substituted raw markers cannot hide two independent live tasks. */
export function requireExclusiveOrdinaryPersistenceWitnesses(game:any,world:unknown){
    assertExclusiveOffers(world);
    const neutralGarrison=requirePlayerNeutralGarrisonWitness(game,world);
    const paidInitialGather=requireOrdinaryPaidOreGatherWitness(game,world);
    if(neutralGarrison&&paidInitialGather)throw competing();
    const easyNeutralGarrison=requireEasyNeutralGarrisonWitness(game,world);
    if(easyNeutralGarrison&&(neutralGarrison||paidInitialGather))throw competingEasy();
    return {neutralGarrison,paidInitialGather,easyNeutralGarrison};
}
/** Paired manager prewrite gate, prior to either parser or restore callback.
 * No-envelope replay must continue normally even with competing actual live
 * tasks. Each original single-kind preflight retains its own exact history,
 * descriptor, raw-wire and frontier checks after this read-only gate. */
export function preflightExclusiveOrdinaryPersistenceResume(game:any,world:unknown,extension:unknown):void{
    if(world===undefined&&extension===undefined)return;
    requireExclusiveOrdinaryPersistenceWitnesses(game,world);
}
