import { expect,test } from "bun:test";
import { authoredCombatMap, authoredCombatGameOpts, createAuthoredCombatGame, createAuthoredCombatPlayer, observeAuthoredCombat, combatProducts } from "../helpers/AuthoredLanCombat";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { MapFile } from "@/data/MapFile";
import {MapDigest} from "@/engine/MapDigest";
test("authored mixed-force raw file carries actual water, structures and exact map identity",()=>{
    const a=authoredCombatMap(),b=authoredCombatMap(),map=MapFile.fromProfileFile(a.freshReader(),"none");
    expect(MapDigest.compute(a)).toBe(MapDigest.compute(b));expect(a.getBytes()).toEqual(b.getBytes());
    expect(map.tiles.filter(t=>t.tileNum===1).length).toBe(56);
    expect(map.structures.length).toBe(10);
    expect(map.waypoints.length).toBe(2);
});
test("ordinary paid mixed-force combat, armor damage, dock repair and actual destruction yield authoritative victory",()=>{
    const file=authoredCombatMap(),{game}=createAuthoredCombatGame(file,authoredCombatGameOpts(file),"authored-combat-test",1);
    game.init(game.getPlayerByName("Blue"));game.start();
    const clients=["Blue","Amber"].map(name=>{const p=createAuthoredCombatPlayer(game,name);const turn=new SoloPlayTurnManager(game,p.player,p.queue,undefined,{recordActions(){}});turn.init();return {p,turn};});
    const obs=observeAuthoredCombat(game),read=obs.read,step=(n:number,i=0)=>{for(let k=0;k<n;k++)clients[i].turn.doGameTurn(game.currentTick*clients[i].turn.getTurnMillis());};
    const who=(i:number,type:string)=>read().sides[i].objects.find((o:any)=>o.name===type);
    const [blue,amber]=clients.map(x=>x.p);
    try{
        step(2);
        for(let i=0;i<2;i++){for(const type of combatProducts)clients[i].p.buy(type);step(1,i);}
        step(350);
        expect(read().births.length).toBe(8);
        for(const team of read().sides){
            expect(team.credits).toBe(1140);
            expect(team.objects.filter((o:any)=>combatProducts.includes(o.name)).map((o:any)=>o.name).sort()).toEqual([...combatProducts].sort());
        }
        blue.attack("TRACKER","Amber","RANGER");step(45);blue.stop("TRACKER");step(10);
        expect(who(1,"RANGER").hp).toBe(70);
        blue.attack("TRACKER","Amber","TRACKER");step(45);blue.stop("TRACKER");step(10);
        expect(who(1,"TRACKER").hp).toBe(165);expect(obs.damage.slice(0,2).map(e=>e.amount)).toEqual([30,15]);
        blue.move("SKIFF",23,24);step(60);amber.move("SKIFF",26,24);step(60,1);
        expect(who(0,"SKIFF").cell).toEqual([23,24]);expect(who(1,"SKIFF").cell).toEqual([26,24]);
        blue.attack("SKIFF","Amber","SKIFF");step(25);blue.stop("SKIFF");step(10);
        amber.attack("SKIFF","Blue","SKIFF");step(25,1);amber.stop("SKIFF");step(10,1);
        expect(who(0,"SKIFF").hp).toBe(120);expect(who(1,"SKIFF").hp).toBe(120);
        blue.dock("SKIFF","DOCK");step(350);
        expect(who(0,"SKIFF").hp).toBe(160);expect(read().sides[0].credits).toBe(1128);
        expect(obs.repair.map(e=>e.kind)).toEqual(["start","finish"]);
        blue.attack("WING","Amber","DEPOT");step(110);
        expect(who(0,"WING").zone).toBe(1);expect(who(1,"DEPOT").hp).toBe(130);
        amber.attack("TRACKER","Blue","WING");step(25,1);amber.stop("TRACKER");step(10,1);
        expect(who(0,"WING").hp).toBe(70);
        amber.attack("WING","Blue","WING");step(1,1);
        for(let i=0;i<200&&who(0,"WING").hp===70;i++)step(1);
        amber.stop("WING");step(8,1);
        expect(who(0,"WING").hp).toBe(45);
        expect(obs.damage.find(e=>e.sourceOwner==="Amber"&&e.source==="WING"&&e.target==="WING")).toMatchObject({sourceZone:1,targetZone:1,amount:25});
        amber.dock("WING","FIELD");step(1,1);
        blue.dock("WING","FIELD");step(180);
        expect(who(0,"WING").docked).toBe(true);expect(who(0,"WING").zone).toBe(0);
        blue.move("SKIFF",23,24);step(60);
        const landHp=who(1,"DEPOT").hp;
        blue.attack("SKIFF","Amber","DEPOT");step(25);blue.stop("SKIFF");step(10);
        expect(landHp-who(1,"DEPOT").hp).toBe(40);
        amber.attack("TRACKER","Blue","SKIFF");step(25,1);amber.stop("TRACKER");step(10,1);
        expect(who(0,"SKIFF").hp).toBe(130);
        for(const target of ["RANGER","TRACKER","WING","SKIFF","VAN","DEPOT","GARAGE","FIELD","YARD","DOCK"]){
            if(read().ended)break;if(!who(1,target))continue;
            const attackers=target==="WING"?["TRACKER","SKIFF"]:target==="SKIFF"?["TRACKER","SKIFF","WING"]:["TRACKER","SKIFF","RANGER","WING"];
            for(const actor of attackers)if(who(0,actor))blue.attack(actor,"Amber",target);
            for(let i=0;i<1250&&who(1,target)&&!read().ended;i++)step(1);
            expect(who(1,target)).toBeUndefined();
        }
        for(let i=0;i<150&&!read().ended;i++)step(1);
        expect(read().ended).toBe(true);expect(read().sides.map(s=>s.defeated)).toEqual([false,true]);
        expect(read().sides[1].objects).toEqual([]);
    }finally{clients.forEach(c=>{c.p.dispose();c.turn.dispose();});game.dispose();}
},30000);
