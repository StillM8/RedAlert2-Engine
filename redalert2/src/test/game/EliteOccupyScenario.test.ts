import {expect,test} from "bun:test";
import {startEliteOccupyScenario,type OccupyCase} from "@/test/helpers/EliteOccupyScenario";
const cases:Array<[OccupyCase,number,string|null,number]>=[
    ["rookie",0,"RookieShot",20],["veteran",1,"RookieShot",20],["elite",2,"EliteShot",50],
    ["elite-fallback",2,"RookieShot",20],["mixed-case",2,"EliteShot",50],["promoted",2,"EliteShot",50],["reset",0,"RookieShot",20],["denied",0,null,0],
];
for(const [name,rank,weapon,damage] of cases) test("live garrison: "+name,()=>{
    const g=startEliteOccupyScenario(name);
    try{
        g.occupy();
        g.step(50);
        expect(g.read().occupants).toBe(name==="denied"?0:1);
        if(name==="reset") expect(g.read().weapon).toBe("EliteShot");
        if(name==="promoted") expect(g.read().weapon).toBe("RookieShot");
        g.applyRank();
        const selected=g.step(1);
        expect(selected.rank).toBe(rank);
        expect(selected.weapon).toBe(weapon);
        expect(selected.damage).toBe(damage);
        const before=selected.hp;
        g.attack();
        for(let i=0;i<50&&g.read().hp===before;i++)g.step(1);
        expect(g.read().hp).toBe(before-damage/10);
        if(name==="mixed-case") expect(g.step(30).hp).toBe(before-damage/10);
        if(name!=="denied") {
            g.evacuate();
            const empty=g.step(15);
            expect(empty.occupants).toBe(0);
            expect(empty.weapon).toBeNull();
            const hp=empty.hp;
            g.attack();
            expect(g.step(30).hp).toBe(hp);
        }
    }finally{g.dispose();}
});
