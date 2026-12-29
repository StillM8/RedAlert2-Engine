import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const assaultLevelCases=[
    "own-omitted","own-zero","own-positive","own-negative",
    "neutral-omitted","neutral-negative",
    "allied-omitted","allied-negative",
    "hostile-negative","raidable-omitted","raidable-negative",
    "type-veto-negative","full-negative",
] as const;
type Mode=typeof assaultLevelCases[number];

export function assaultLevelSkirmish(mode:Mode) {
    const cfg=rules.clone(), graphics=art.clone();
    const neutral=mode.startsWith("neutral"), ally=mode.startsWith("allied");
    const raid=mode.startsWith("raidable"), hostile=mode.startsWith("hostile");
    const owner=neutral?"Neutral":ally?"Azure":raid||hostile?"Amber":"Blue";
    const level=mode.endsWith("negative")?"Assaulter.Level=-1":mode.endsWith("positive")?"Assaulter.Level=3":mode.endsWith("zero")?"Assaulter.Level=0":"";
    cfg.mergeWith(new IniFile(`[BuildingTypes]
1=SHELTER
[SHELTER]
Strength=300
Sight=6
Armor=steel
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=${mode==="full-negative"?1:3}
CanPassiveAquire=no
CanRetaliate=no
CanBeOccupiedBy=${mode==="type-veto-negative"?"OTHER":"SENTRY,RAIDER"}
${level}
${raid?"Bunker.Raidable=yes":""}
[InfantryTypes]
1=SENTRY
2=RAIDER
[SENTRY]
Strength=100
Armor=steel
Sight=4
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
OccupyWeapon=FixtureShot
CanPassiveAquire=no
CanRetaliate=no
[RAIDER]
Strength=100
Armor=steel
Sight=4
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
Assaulter=yes
Assaulter.Level=15
OccupyWeapon=FixtureShot
CanPassiveAquire=no
CanRetaliate=no
[FixtureShot]
Damage=1
ROF=3000
Range=1
Speed=100
Projectile=FixtureInstant
Warhead=DAMAGE
[FixtureInstant]
Inviso=yes
AG=yes
AA=no`));
    graphics.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[SENTRY]\n[RAIDER]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary garrison assault level
MultiplayerOnly=yes
[Map]
Size=0,0,42,42
LocalSize=2,3,37,36
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=26018
1=41039
${ally?"2=38019":""}
[Structures]
0=Blue,DEPOT,256,21,30,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,39,33,0,None,0,0,1,Guard,0,0,0,0,0
2=${owner},SHELTER,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0
${ally?"3=Azure,DEPOT,256,21,35,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,SENTRY,256,24,25,1,Guard,0,None,0,0,0,0
1=Blue,SENTRY,256,26,27,1,Guard,0,None,0,0,0,0
2=Amber,SENTRY,256,28,25,1,Guard,0,None,0,0,0,0
3=Amber,RAIDER,256,28,27,1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions:blueApi,turns:blueTurns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,ally);
    const amber=game.getPlayerByName("Amber"), azure=ally?game.getPlayerByName("Azure"):undefined;
    // Authored initial alliance, using the real alliances model (the
    // ordinary Battle fixture does not establish preset team alliances).
    if(azure)game.alliances.forceAlliance(blue,azure);
    function bind(player:any) {
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,player.name);
        const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});
        turns.init();
        return {api:new ActionsApi(game as any,factory,queue,player),turns};
    }
    const amberBound=bind(amber), azureBound=azure?bind(azure):undefined;
    const players=new Map<any,{api:ActionsApi,turns:SoloPlayTurnManager}>([[blue,{api:blueApi,turns:blueTurns}],[amber,amberBound]]);
    if(azure)players.set(azure,azureBound!);
    const initialOwner=(game.world.getAllObjects().find(o=>o.name==="SHELTER") as any).owner;
    const host=initialOwner.getOwnedObjects(true).find((o:any)=>o.name==="SHELTER") as any;
    const own=blue.getOwnedObjects(true).filter(o=>o.name==="SENTRY").sort((a,b)=>a.id-b.id) as any[];
    const outsider=amber.getOwnedObjects(true).find(o=>o.name==="SENTRY") as any;
    const raider=amber.getOwnedObjects(true).find(o=>o.name==="RAIDER") as any;
    if(own.length!==2||!outsider||!raider||!host)throw Error("Authored garrison actors missing");
    const readUnit=(u:any)=>({id:u.id,owner:u.owner.name,spawned:u.isSpawned,limbo:!!u.limboData,
        owned:u.owner.getOwnedObjects(true).includes(u),destroyed:u.isDestroyed,hp:u.healthTrait.getHitPoints()});
    const read=()=>({tick:game.currentTick,hostOwner:host.owner.name,neutral:host.owner.isNeutral,hostHP:host.healthTrait.getHitPoints(),
        temporary:host.garrisonTrait.isTemporarilyOccupied(),roster:host.garrisonTrait.getOccupantsInEntryOrder().map((u:any)=>u.id),
        own:own.map(readUnit),outsider:readUnit(outsider),raider:readUnit(raider)});
    const tick=(player=blue)=>{const t=players.get(player)!.turns;t.doGameTurn(game.currentTick*t.getTurnMillis());};
    const enter=(u:any)=>{players.get(u.owner)!.api.orderUnits([u.id],OrderType.Occupy,host.id);
        for(let i=0;i<160&&u.isSpawned;i++)tick(u.owner);
        for(let i=0;i<5;i++)tick(u.owner);
        return read();};
    try{
        for(let i=0;i<5;i++)tick();
        const before=read(), first=enter(own[0]), second=enter(own[1]);
        let hostileOrdinary:any=null, hostileAssaulter:any=null, emptyAfter:any=null, afterForeign:any=null;
        if(!hostile&&!raid&&host.owner!==amber)hostileOrdinary=enter(outsider);
        if(mode.endsWith("negative")&&!hostile&&host.owner!==amber&&host.garrisonTrait.getOccupantCount()>0){
            // This tests only the negative target's existing rejection of a
            // high-level authored assaulter, not positive hostile assault.
            hostileAssaulter=enter(raider);
        }
        if(host.garrisonTrait.getOccupantCount()>0){
            captureWorldState(game); // stable occupied state remains valid
            const p=host.owner;players.get(p)!.api.orderUnits([host.id],OrderType.DeploySelected);
            for(let i=0;i<150&&host.garrisonTrait.getOccupantCount()>0;i++)tick(p);
            for(let i=0;i<5;i++)tick(p);
            emptyAfter=read();
            if(neutral||raid)afterForeign=enter(outsider);
            captureWorldState(game);
        }
        return {before,first,second,hostileOrdinary,hostileAssaulter,emptyAfter,afterForeign};
    }finally{azureBound?.turns.dispose();amberBound.turns.dispose();blueTurns.dispose();game.dispose();}
}
