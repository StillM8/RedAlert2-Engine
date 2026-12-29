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
import { authoredWeaponAmmo, weaponHasAmmo } from "@/extensions/ares/AresWeaponAmmo";
import { AttackTrait } from "@/game/gameobject/trait/AttackTrait";
import { WeaponRules } from "@/game/rules/WeaponRules";
import { IniSection } from "@/data/IniSection";
import { WeaponType } from "@/game/WeaponType";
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

// Real queue and turn manager drive the normal AttackOrder → AttackTask → Weapon → projectile path.
const baseWeapon = "IsSelectableCombatant=yes\nSight=10\nROT=10\nTurret=yes\nCanPassiveAquire=no\nPrimary=BenchShot\nSecondary=BenchFree\n";
function weapons(primaryCost: string, secondaryCost: string, burst=1) {
    return "[BenchShot]\nDamage=9\nROF=6\nRange=8\nSpeed=100\nProjectile=BenchInstant\nWarhead=DAMAGE\nBurst="+burst+"\n"+primaryCost
        +"\n[BenchFree]\nDamage=2\nROF=6\nRange=8\nSpeed=100\nProjectile=BenchInstant\nWarhead=DAMAGE\n"+secondaryCost
        +"\n[BenchInstant]\nInviso=yes\nAG=yes";
}
function combat(tags: string, cost: string, free = "Ammo=0", burst=1) {
    const s=scenario("",baseWeapon+tags+"\n"+weapons(cost,free,burst),"Strength=1000");
    const [_,van,target]=s.actors;
    const blue=s.game.getPlayerByName("Blue"), queue=new ActionQueue(), factory=new ActionFactory();
    new ActionFactoryReg().register(factory,s.game,blue.name);
    const turns=new SoloPlayTurnManager(s.game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(s.game as any,factory,queue,blue);
    const step=()=>turns.doGameTurn(s.game.currentTick*turns.getTurnMillis());
    const attack=()=>api.orderUnits([van.id],OrderType.Attack,target.id);
    const until=(predicate:()=>boolean,max=100)=> { for (let i=0; i<max&&!predicate();i++) step(); };
    return {...s,van,target,attack,step,until,close(){turns.dispose();s.game.dispose();}};
}
describe("Ares weapon-local ammo costs and fallback",()=>{
    test("an insufficient nonzero magazine holds its attack until enough rounds reload",()=>{
        const s=combat("Ammo=5\nInitialAmmo=1\nReload=60","Ammo=3");
        try {
            const hp=s.target.healthTrait.health;
            s.attack(); for(let i=0;i<110;i++) s.step();
            expect(s.target.healthTrait.health).toBe(hp);
            expect(s.van.ammo).toBe(2);
            s.until(()=>s.target.healthTrait.health<hp,50);
            expect(s.target.healthTrait.health).toBeLessThan(hp);
            expect(s.van.ammo).toBe(0);
        } finally{s.close();}
    });
    test("a selected zero-cost weapon fires with an empty magazine and never resets reload",()=>{
        const s=combat("Ammo=5\nInitialAmmo=0\nReload=100","Ammo=0");
        try{
            const hp=s.target.healthTrait.health;
            s.attack(); for(let i=0;i<99;i++)s.step();
            expect(s.target.healthTrait.health).toBeLessThan(hp);
            expect(s.van.ammo).toBe(0);
            s.step(); expect(s.van.ammo).toBe(1);
        } finally{s.close();}
    });
    test("one attack automatically switches to zero-cost fallback and returns to primary after reload",()=>{
        const s=combat("Ammo=3\nInitialAmmo=3\nReload=24\nReloadAmount=3\nNoAmmoWeapon=1\nNoAmmoAmount=2","Ammo=3");
        try{
            const hp=s.target.healthTrait.health;
            s.attack(); s.until(()=>s.target.healthTrait.health<hp);
            const first=s.target.healthTrait.health;
            expect(hp-first).toBeCloseTo(0.9,5); expect(s.van.ammo).toBe(0);
            s.until(()=>s.target.healthTrait.health<first,18);
            const second=s.target.healthTrait.health;
            expect(first-second).toBeCloseTo(0.2,5);
            s.until(()=>s.van.ammo===3,30);
            expect(s.van.ammo).toBe(3);
            const before=s.target.healthTrait.health;
            s.until(()=>s.target.healthTrait.health<before,35);
            expect(before-s.target.healthTrait.health).toBeCloseTo(0.9,5);
            expect(s.van.ammo).toBe(0);
        } finally{s.close();}
    });
    test("the initial nonzero threshold selects only the configured fallback",()=>{
        const s=combat("Ammo=5\nInitialAmmo=2\nNoAmmoWeapon=1\nNoAmmoAmount=2","Ammo=1");
        try {
            const hp=s.target.healthTrait.health;s.attack();
            s.until(()=>s.target.healthTrait.health<hp);
            expect(hp-s.target.healthTrait.health).toBeCloseTo(0.2,5);
            expect(s.van.ammo).toBe(2);
        } finally{s.close();}
    });
    test("omitting weapon Ammo preserves default one-round behavior",()=>{
        const s=combat("Ammo=3\nInitialAmmo=3","","");
        try{
            const hp=s.target.healthTrait.health; s.attack();
            s.until(()=>s.target.healthTrait.health<hp);
            expect(hp-s.target.healthTrait.health).toBeCloseTo(0.9,5); expect(s.van.ammo).toBe(2);
        } finally{s.close();}
    });
    test("an explicit multi-round burst never emits an unaffordable second projectile",()=>{
        const s=combat("Ammo=3\nInitialAmmo=3","Ammo=2","",2);
        try{
            const hp=s.target.healthTrait.health;s.attack();
            s.until(()=>s.target.healthTrait.health<hp);
            for(let i=0;i<45;i++)s.step();
            expect(hp-s.target.healthTrait.health).toBeCloseTo(0.9,5); expect(s.van.ammo).toBe(1);
        } finally{s.close();}
    });
    test("a manual-reload insufficient weapon waits without shooting or gaining ammo",()=>{
        const s=combat("Ammo=5\nInitialAmmo=1\nManualReload=yes\nReload=1","Ammo=3");
        try {
            const hp=s.target.healthTrait.health; s.attack();
            for(let i=0;i<110;i++)s.step();
            expect(s.target.healthTrait.health).toBe(hp);expect(s.van.ammo).toBe(1);
            expect(s.van.unitOrderTrait.getTasks().length).toBeGreaterThan(0);
        } finally {s.close();}
    });
    test("an explicitly configured fallback cannot override DeployFire selection",()=>{
        const primary={rules:{areaFire:false}}, secondary={rules:{areaFire:false}};
        const actor:any={primaryWeapon:primary,secondaryWeapon:secondary,ammoTrait:new AmmoTrait(3,0),
            rules:{deployFire:true,aresUnit:{reload:{noAmmoAmount:0,noAmmoWeapon:1}}},
            isInfantry:()=>true,isVehicle:()=>false,isBuilding:()=>false,armedTrait:{getDeployFireWeapon:()=>primary},
            deployerTrait:{isDeployed:()=>true}};
        const trait = new AttackTrait({},{});
        expect(trait.selectDefaultWeapon(actor)).toBe(primary);
        expect(trait.getAvailableWeapons(actor,false,false)).toEqual([primary]);
    });
    test("aircraft, absent costs, negative cost and unlimited stock are explicit controls",()=>{
        const section=new IniSection("Bench");
        expect(new WeaponRules(section).ammoCost).toBeUndefined();
        section.set("Ammo","3");const weapon={rules:new WeaponRules(section),type:WeaponType.Primary};
        expect(authoredWeaponAmmo({isAircraft:()=>true},weapon)).toBeUndefined();
        expect(weaponHasAmmo({isAircraft:()=>true,ammo:1},weapon)).toBe(true);
        expect(weaponHasAmmo({isAircraft:()=>true,ammo:0},weapon)).toBe(false);
        expect(weaponHasAmmo({isAircraft:()=>false,ammo:-1},weapon)).toBe(true);
        section.set("Ammo","-2");const free={rules:new WeaponRules(section),type:WeaponType.Primary};
        expect(free.rules.ammoCost).toBe(0);
        expect(weaponHasAmmo({isAircraft:()=>false,ammo:0},free)).toBe(true);
    });
    test("fresh-world restore after zero-cost firing keeps consumed ammo and the reload phase",()=>{
        const make=()=>combat("Ammo=3\nInitialAmmo=0\nReload=36\nReloadAmount=3\nNoAmmoWeapon=1","Ammo=3");
        const a=make(),b=make();
        try {
            a.attack();let hp=a.target.healthTrait.health;a.until(()=>a.target.healthTrait.health<hp);
            expect(a.van.ammo).toBe(0);
            // Stop explicitly: the world checkpoint currently does not claim
            // arbitrary in-flight attack-task restoration. The reload phase
            // and weapon canonical state still must restore exactly.
            a.van.unitOrderTrait.cancelAllTasks(); a.until(()=>!a.van.unitOrderTrait.hasTasks(),20);
            const snapshot=JSON.parse(JSON.stringify(captureWorldState(a.game)));
            restoreWorldState(b.game,snapshot,{strict:true});
            expect(b.van.ammoTrait.captureState()).toEqual(a.van.ammoTrait.captureState());
            expect(b.van.primaryWeapon.getHash()).toBe(a.van.primaryWeapon.getHash());
            expect(b.van.secondaryWeapon.getHash()).toBe(a.van.secondaryWeapon.getHash());
            for(let i=0;i<30;i++){
                a.game.update();b.game.update();
                expect(b.van.ammoTrait.captureState()).toEqual(a.van.ammoTrait.captureState());
            }
            expect(b.van.ammo).toBe(3);
        } finally{a.close();b.close();}
    });
});
