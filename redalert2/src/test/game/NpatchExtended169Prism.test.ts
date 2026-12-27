import {expect,test} from "bun:test";
import {MapFile} from "@/data/MapFile";
import {IniFile} from "@/data/IniFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function prismGame(edition:NpatchEdition, rank:number, opts:{authored?:boolean,supportWeapon?:boolean,reverse?:boolean,veteranDelay?:number}={}) {
    const config=rules.clone(), graphics=art.clone();
    config.mergeWith(new IniFile(`[General]
PrismType=PRISM
PrismSupportMax=3
PrismSupportModifier=150%
PrismSupportDelay=20
PrismSupportDuration=6
${opts.veteranDelay!==undefined?"PrismSupportDelayVeteran="+opts.veteranDelay:opts.authored===false?"":"PrismSupportDelayVeteran=11\nPrismSupportDelayElite=7"}
VeteranRatio=1
[BuildingTypes]
1=PRISM
2=TARGET
[PRISM]
Strength=300
Cost=100
Trainable=yes
Armor=steel
Sight=10
Owner=Indigo,Ochre
Primary=Ray
ElitePrimary=EliteRay
CanPassiveAquire=no
CanRetaliate=no
${opts.supportWeapon?"PrismForwarding.SupportWeapon=FeedRay":""}
[TARGET]
Strength=10000
Armor=steel
Sight=1
Owner=Indigo,Ochre
Cost=0
[Ray]
Damage=25
ROF=4
Range=9
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[EliteRay]
Damage=50
ROF=3
Range=9
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[FeedRay]
Damage=0
ROF=19
Range=9
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=no
`));
    graphics.mergeWith(new IniFile("[PRISM]\nFoundation=1x1\n[TARGET]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored prism support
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
0=Blue,PRISM,256,${opts.reverse?21:22},22,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,PRISM,256,${opts.reverse?22:21},22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,TARGET,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,TARGET,256,23,24,0,None,0,0,1,Guard,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const mode=new GameModes(new IniFile("[Battle]\n0=Battle,Prism,local.ini,standard,yes"),()=>config);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map,terrain,config,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        mode,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const player=game.getPlayerByName("Blue");game.init(player);game.start();
    const all=game.world.getAllObjects();
    const find=(x:number,y:number)=>all.find(o=>o.tile.rx===x&&o.tile.ry===y) as any;
    const master=find(22,22),provider=find(21,22),primaryTarget=find(25,22),otherTarget=find(23,24);
    // Explicit fixture initial rank; attack, support and rearm occur through real commands/ticks.
    provider.veteranTrait.setRelativeXP(rank);
    expect(provider.veteranLevel).toBe(rank);
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,player.name);
    const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});turns.init();
    const api=new ActionsApi(game as any,factory,queue,player);
    const beams:Array<{tick:number,source:number,target:number,rof:number}>=[];
    game.events.subscribe(EventType.PrismSupportBeam,(e:any)=>beams.push({tick:game.currentTick,source:e.source.id,target:e.target.id,rof:e.profile.rof}));
    const step=(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const until=(f:()=>boolean,n=100)=>{for(let i=0;i<n&&!f();i++)step();expect(f()).toBe(true);};
    function supportAndRecover() {
        const before=primaryTarget.healthTrait.health;
        api.orderUnits([master.id],OrderType.Attack,primaryTarget.id);
        until(()=>beams.length>0);
        const beam=beams[0];expect(beam.source).toBe(provider.id);expect(beam.target).toBe(master.id);
        const initialDelay=provider.prismSupportTrait.captureState().supportCooldownTicks;
        until(()=>primaryTarget.healthTrait.health<before);
        api.orderUnits([master.id],OrderType.Stop);
        api.orderUnits([provider.id],OrderType.Attack,otherTarget.id);
        const secondHealth=otherTarget.healthTrait.health;
        until(()=>otherTarget.healthTrait.health<secondHealth,120);
        return {supportDelay:beam.rof,initialDelay,firstOwnAttackAfter:game.currentTick-beam.tick, ownRof:provider.primaryWeapon.rules.rof};
    }
    return {supportAndRecover,dispose(){turns.dispose();game.dispose();}};
}

test("NPatch #169 ranked support receives separate authored offline durations when firing real support beam",()=>{
    for(const [rank,delay,rof] of [[0,20,4],[1,11,4],[2,7,3]]) {
        const g=prismGame("extended-169",rank);
        try{
            const observation=g.supportAndRecover();
            expect(observation.supportDelay).toBe(delay);
            expect(observation.initialDelay).toBeGreaterThanOrEqual(delay-1);
            expect(observation.firstOwnAttackAfter).toBeGreaterThanOrEqual(delay);
            expect(observation.firstOwnAttackAfter).toBeLessThanOrEqual(delay+3);
            expect(observation.ownRof).toBe(rof);
        }finally{g.dispose();}
    }
});
test("NPatch #169 omitted rank delays use documented independent defaults of 45",()=>{
    for(const rank of [1,2]) {
        const g=prismGame("extended-169",rank,{authored:false});
        try{const o=g.supportAndRecover();expect(o.supportDelay).toBe(45);expect(o.firstOwnAttackAfter).toBeGreaterThanOrEqual(45);}
        finally{g.dispose();}
    }
});
test("Stock profile ignores NPatch tags; adjacent custom Ares support weapon retains its authored ROF",()=>{
    const stock=prismGame("none",2);
    try {expect(stock.supportAndRecover().supportDelay).toBe(20);} finally{stock.dispose();}
    const custom=prismGame("extended-169",2,{supportWeapon:true});
    try {expect(custom.supportAndRecover().supportDelay).toBe(19);} finally{custom.dispose();}
});

test("NPatch default independence and explicit zero do not borrow the other rank or normal delay",()=>{
    for(const [rank,delay] of [[1,0],[2,45]]) {
        const g=prismGame("extended-169",rank,{veteranDelay:0});
        try{const o=g.supportAndRecover();expect(o.supportDelay).toBe(delay);expect(o.firstOwnAttackAfter).toBeLessThanOrEqual(delay+4);}
        finally{g.dispose();}
    }
});
test("NPatch ranked cooldown remains bounded with reversed map object creation order",()=>{
    const g=prismGame("extended-169",1,{reverse:true});
    try{const o=g.supportAndRecover();expect(o.supportDelay).toBe(11);
        expect(o.firstOwnAttackAfter).toBeGreaterThanOrEqual(11);expect(o.firstOwnAttackAfter).toBeLessThanOrEqual(14);}
    finally{g.dispose();}
});
