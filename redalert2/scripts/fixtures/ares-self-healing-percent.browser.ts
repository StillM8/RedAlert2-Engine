import "@/setupThreeGlobal";
import {selfHealingSkirmish} from "@/test/helpers/AresSelfHealingCadence";
(window as any).runSelfHealingPercent=()=>({
    sharedFraction:selfHealingSkirmish("cap",{Max:"0.6"}),
    sharedPercent:selfHealingSkirmish("cap",{Max:"60%"}),
    rankFraction:selfHealingSkirmish("rank",{Max:"0.5",VeteranMax:"0.6",EliteMax:"0.55"}),
    rankPercent:selfHealingSkirmish("rank",{Max:"50%",VeteranMax:"60%",EliteMax:"55%"}),
    rookie:selfHealingSkirmish("cap",{Max:"50%",RookieMax:"60 %"}),
    invalidRank:selfHealingSkirmish("rank",{Max:"60%",VeteranMax:"oops%",EliteMax:"55%"}),
    missing:selfHealingSkirmish("cap",{Max:null}),
    malformed:selfHealingSkirmish("cap",{Max:"60%junk"}),
    zeroPercent:selfHealingSkirmish("zero-rate",{Max:"0%"}),
    zeroFraction:selfHealingSkirmish("zero-rate",{Max:"0"}),
    negativePercent:selfHealingSkirmish("zero-rate",{Max:"-20%"}),
    negativeFraction:selfHealingSkirmish("zero-rate",{Max:"-.2"}),
    overPercent:selfHealingSkirmish("zero-rate",{Max:"150%"}),
    overFraction:selfHealingSkirmish("zero-rate",{Max:"1.5"}),
});
