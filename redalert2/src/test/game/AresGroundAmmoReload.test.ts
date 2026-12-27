import { describe, expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { GameModes } from "@/game/ini/GameModes";
import { AmmoTrait } from "@/game/gameobject/trait/AmmoTrait";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { BoxedVar } from "@/util/BoxedVar";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

function scenario(infantry: string, vehicle: string, building: string) {
    const config = rules.clone();
    const name = ["MECHANIC","VAN","DEPOT"] as const;
    const tags = [infantry,vehicle,building];
    for (let i=0; i<3; i++) config.mergeWith(new IniFile("["+name[i]+"]\nAmmo=9\nInitialAmmo=0\n"+tags[i]));
    const map = new MapFile().fromString(`[Basic]
Name=Ammo bench
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0
`);
    const terrain = {getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes = new GameModes(new IniFile("[Battle]\n0=Battle,Ammo bench,local.ini,standard,yes"),()=>config);
    const players = ["Blue","Amber"].map((n,i)=>({name:n,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game = GameFactory.create(map as any,terrain,config,art,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:0,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,
            cratesAppear:false,superWeapons:false,humanPlayers:players,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    game.init(game.getPlayerByName("Blue")); game.start();
    const actors = name.map(n => game.world.getAllObjects().find(o => o.name === n)!);
    const tick = (n:number) => { for(let i=0;i<n;i++) game.update(); return actors.map(o=>o.ammo); };
    return { game, actors, tick };
}

describe("authored Ares ground ammo in real skirmish ticks",()=>{
    test("empty and partial magazines use independent frame intervals and signed integer amounts",()=>{
        const s = scenario("Reload=4\nEmptyReload=2\nReloadAmount=3\nEmptyReloadAmount=2",
            "Reload=3\nReloadAmount=2", "Reload=4");
        try {
            expect(s.tick(1)).toEqual([0,0,0]); expect(s.tick(1)).toEqual([2,0,0]);
            expect(s.tick(1)).toEqual([2,2,0]); expect(s.tick(1)).toEqual([2,2,1]);
            expect(s.tick(2)).toEqual([5,4,1]); expect(s.tick(20)).toEqual([9,9,6]);
        } finally { s.game.dispose(); }
    });
    test("a player-ordered attack consumes ammunition before a later live reload supplies the next shot",()=>{
        const s = scenario("", "IsSelectableCombatant=yes\nSight=10\nInitialAmmo=1\nAmmo=1\nReload=30\nROT=10\nTurret=yes\nPrimary=BenchShot\n"
            + "CanPassiveAquire=no\n[BenchShot]\nDamage=7\nROF=15\nRange=8\nSpeed=100\nProjectile=BenchInstant\nWarhead=DAMAGE\n"
            + "[BenchInstant]\nInviso=yes\nAG=yes", "");
        const [_, van, target] = s.actors;
        const blue=s.game.getPlayerByName("Blue"), queue=new ActionQueue(), factory=new ActionFactory();
        new ActionFactoryReg().register(factory,s.game,blue.name);
        const turns=new SoloPlayTurnManager(s.game,blue,queue,undefined,{recordActions(){}});
        turns.init();
        const api=new ActionsApi(s.game as any,factory,queue,blue);
        const step=()=>turns.doGameTurn(s.game.currentTick*turns.getTurnMillis());
        try {
            const startHp=target.healthTrait.health;
            api.orderUnits([van.id],OrderType.Attack,target.id);
            for(let i=0;i<100 && van.ammo>0;i++) step();
            expect(van.ammo).toBe(0);
            for(let i=0;i<15 && target.healthTrait.health===startHp;i++) step();
            const afterHit=target.healthTrait.health;
            expect(afterHit).toBeLessThan(startHp);
            for(let i=0;i<60 && van.ammo===0;i++) step();
            expect(van.ammo).toBe(1);
            api.orderUnits([van.id],OrderType.Attack,target.id);
            for(let i=0;i<60 && target.healthTrait.health===afterHit;i++) step();
            expect(target.healthTrait.health).toBeLessThan(afterHit);
        } finally { turns.dispose(); s.game.dispose(); }
    });
    test("negative normal counts can deplete; zero or negative empty counts never refill",()=>{
        const s=scenario("InitialAmmo=3\nReload=2\nReloadAmount=-2", "Reload=1\nEmptyReloadAmount=0",
            "Reload=1\nEmptyReloadAmount=-1");
        try { expect(s.tick(2)).toEqual([1,0,0]); expect(s.tick(2)).toEqual([0,0,0]); expect(s.tick(8)).toEqual([0,0,0]); }
        finally { s.game.dispose(); }
    });
    test("manual reload, hospitals, armories and absent tags keep their existing behavior",()=>{
        for (const flag of ["Hospital=yes","Armory=yes"]) {
            const s=scenario("Reload=1\nManualReload=yes", "", "Reload=1\n"+flag);
            try { expect(s.tick(5)).toEqual([0,0,0]); } finally { s.game.dispose(); }
        }
    });
    test("independent fresh-world restore retains the partial countdown and hash",()=>{
        const make=()=>scenario("Reload=5\nReloadAmount=3","Reload=2","Reload=3");
        const a=make(), b=make();
        try {
            a.tick(3);
            restoreWorldState(b.game,JSON.parse(JSON.stringify(captureWorldState(a.game))),{strict:true});
            for(let i=0;i<11;i++) {
                expect(b.tick(1)).toEqual(a.tick(1));
                expect(b.actors[0].ammoTrait.getHash()).toBe(a.actors[0].ammoTrait.getHash());
            }
            expect(b.actors[0].ammo).toBe(6);
        } finally { a.game.dispose(); b.game.dispose(); }
    });
    test("legacy ammo-only state restores; invalid timer is rejected before mutations",()=>{
        const a=new AmmoTrait(9,3); a.restoreState({ammo:2}); const original=a.getHash();
        expect(()=>a.restoreState({ammo:1,elapsedReloadTicks:-1})).toThrow();
        expect(a.ammo).toBe(2); expect(a.getHash()).toBe(original);
    });
});
