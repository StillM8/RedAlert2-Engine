import {expect,test} from "bun:test";
import {startOpenTransportScenario} from "@/test/helpers/OpenTransportScenario";

function runKill(edition:"none"|"extended-169", authorFlag?: boolean, elite=false, trainable=true, useOwnWeapon=false) {
    const overlay=`[General]
VeteranRatio=100
[DEPOT]
Strength=8
Cost=11
[VAN]
Cost=100
Trainable=yes
${authorFlag===undefined?"":"TrainPassengers="+(authorFlag?"yes":"no")}
[RIDER]
Trainable=${trainable?"yes":"no"}
`;
    const g=startOpenTransportScenario(useOwnWeapon?"missing-secondary":elite?"elite-secondary":"secondary-bonus",{overlay,npatchEdition:edition});
    try {
        g.board(); expect(g.step(100).passengers).toBe(1);
        expect(g.read().weapon).toBe(useOwnWeapon?"OwnShot":elite?"RiderEliteSecondary":"RiderSecondary");
        g.attack();
        for(let i=0;i<100&&g.read().hp>0;i++) g.step();
        expect(g.read().hp).toBe(0);
        return g.readExperience();
    } finally {g.dispose();}
}

test("NPatch Extended #169: real boarded passenger scores its shot instead of the vehicle",()=>{
    expect(runKill("extended-169",true)).toEqual({rider:11,van:0});
});
test("stock, omitted and explicit no retain vehicle XP",()=>{
    for(const [edition,tag] of [["none",true],["extended-169",undefined],["extended-169",false]] as const)
        expect(runKill(edition,tag)).toEqual({rider:0,van:11});
});
test("elite, untrainable and non-firing passengers do not steal vehicle XP",()=>{
    expect(runKill("extended-169",true,true)).toEqual({rider:0,van:11});
    expect(runKill("extended-169",true,false,false)).toEqual({rider:0,van:11});
    expect(runKill("extended-169",true,false,true,true)).toEqual({rider:0,van:11});
});
