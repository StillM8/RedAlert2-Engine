import "@/setupThreeGlobal";
import {runLowPowerDegrade,type LowPowerDegradeProbe} from "@/test/helpers/AresLowPowerDegrade";
const cases:readonly [string,LowPowerDegradeProbe][]=[
    ["fractions",{enabled:"yes",percentage:"0.6"}],
    ["percent",{enabled:"yes",percentage:"60%"}],
    ["default-yellow",{enabled:"yes"}],
    ["disabled",{enabled:"no"}],["absent",{}],
    ["zero-amounts",{enabled:"yes",normal:0,consumer:0,percentage:"60%"}],
    ["purchase-sale-yes",{enabled:"yes",mode:"recovery",percentage:"60%"}],
    ["purchase-sale-no",{enabled:"no",mode:"recovery",percentage:"60%"}],
    ["type-zero",{enabled:"yes",mode:"death",percentage:"60%",frailPercentage:"0"}],
    ["global-zero",{enabled:"yes",mode:"death",percentage:"0"}],
    ["frail-default",{enabled:"yes",mode:"death"}],
    ["last-false",{enabled:"yes",mode:"last",frailPercentage:"0",shortGame:false}],
    ["last-true",{enabled:"yes",mode:"last",frailPercentage:"0",shortGame:true}],
    ["c4-half-verses",{enabled:"yes",mode:"death",c4Verses:"50%"}],
    ["zero-verses",{enabled:"yes",mode:"death",frailPercentage:"0",c4Verses:"0%"}],
    ["ordinary-immune",{enabled:"yes",mode:"death",frailPercentage:"0",frailImmune:true}],
];
(window as any).runAresLowPowerDegrade=()=>Object.fromEntries(cases.map(([name,probe])=>[name,runLowPowerDegrade(probe)]));
