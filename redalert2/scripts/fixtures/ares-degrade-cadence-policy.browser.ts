import "@/setupThreeGlobal";
import {runLowPowerDegrade, type LowPowerDegradeProbe} from "@/test/helpers/AresLowPowerDegrade";
import {runAresDegradesCampaign, type DegradesCampaignProbe} from "@/test/helpers/AresDegradesCampaignPolicy";

// Run normal authored worlds in Chromium, not precomputed Node results.
const on = {enabled:"yes", percentage:"60%"} as const;
const skirmishes: [string,LowPowerDegradeProbe][] = [
    ["18",{...on,damageDelay:".02"}],["36",{...on,damageDelay:".04"}],
    ["29",{...on,damageDelay:".033"}],["900",{...on,damageDelay:"1",untilTick:1801}],
    ["legacy",on],["explicit15",{...on,damageDelay:".0167"}],
    ["speed4",{...on,damageDelay:".02",gameSpeed:4}],["speed5",{...on,damageDelay:".02",gameSpeed:5}],
    ["paid18",{...on,damageDelay:".02",mode:"recovery"}],["paid36",{...on,damageDelay:".04",mode:"recovery"}],
    ["paidOff",{enabled:"no",damageDelay:".02",mode:"recovery"}],
    ["default",{...on,amberLow:true}],["yes",{...on,amberLow:true,blueCountryDegrades:"yes",amberCountryDegrades:"yes"}],
    ["blueOff",{...on,amberLow:true,blueCountryDegrades:"no"}],["amberOff",{...on,amberLow:true,amberCountryDegrades:"no"}],
    ["bothOff",{...on,amberLow:true,blueCountryDegrades:"no",amberCountryDegrades:"no"}],
    ["sole",{...on,mode:"last",frailPercentage:"0",shortGame:true,blueCountryDegrades:"no"}],
    ["mpHouse",{...on,amberLow:true,blueCountryDegrades:"yes",amberCountryDegrades:"no",mpHouseDegrades:{blue:"no",amber:"yes"}}],
];
const missions:[string,DegradesCampaignProbe][]=[
    ["soloDefault",{}],["soloOverride",{indigo:"no",ochre:"yes",lead:"yes",guard:"no"}],
    ["soloOptOut",{lead:"no",guard:"yes"}],["soloDisabled",{enabled:"no",indigo:"yes",ochre:"yes",lead:"yes",district:"yes",guard:"yes"}],
];
(window as any).aresDegradeCases=()=>({
    skirmish:Object.fromEntries(skirmishes.map(([key,options])=>[key,runLowPowerDegrade(options)])),
    mission:Object.fromEntries(missions.map(([key,options])=>[key,runAresDegradesCampaign(options)])),
});
