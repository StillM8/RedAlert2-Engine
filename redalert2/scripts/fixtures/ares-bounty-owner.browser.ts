import "@/setupThreeGlobal";
import {runBountyOwner,bountyOwnerCases} from "@/test/helpers/AresBountyOwner";
(window as any).runAresBountyOwner=()=>bountyOwnerCases.map(runBountyOwner);
