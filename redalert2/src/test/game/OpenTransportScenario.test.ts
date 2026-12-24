import {expect,test} from "bun:test";
import {startOpenTransportScenario,type OpenTransportCase} from "@/test/helpers/OpenTransportScenario";
export const transportCases:Array<[OpenTransportCase,string,number,number]>=[
    ["default","RiderPrimary",20,1],["primary-bonus","RiderPrimary",30,1],
    ["secondary-bonus","RiderSecondary",60,1],["elite-secondary","RiderEliteSecondary",90,1],
    ["no-multiplier","RiderSecondary",40,1],["audited-global","RiderSecondary",110,1],
    ["missing-secondary","OwnShot",10,0],["closed-transport","OwnShot",10,0],["unsafe-secondary","OwnShot",10,0],
];
for(const [name,weapon,damage,armed] of transportCases) test("live transport fire: "+name,()=>{
    const g=startOpenTransportScenario(name);
    try {
        expect(g.read().weapon).toBe("OwnShot");
        g.board();const loaded=g.step(100);
        expect(loaded.passengers).toBe(1);expect(loaded.armedRiders).toBe(armed);
        expect(loaded.weapon).toBe(weapon);
        const before=loaded.hp;g.attack();
        for(let i=0;i<100&&g.read().hp===before;i++)g.step(1);
        expect(g.read().hp).toBe(before-damage/10);
        g.evacuate();const empty=g.step(100);
        expect(empty.passengers).toBe(0);expect(empty.weapon).toBe("OwnShot");
        expect(empty.armedRiders).toBe(0);
        if(armed) {
            g.attack();
            for(let i=0;i<100&&g.read().hp===empty.hp;i++)g.step(1);
            expect(g.read().hp).toBe(empty.hp-1);
        }
    }finally{g.dispose();}
});
