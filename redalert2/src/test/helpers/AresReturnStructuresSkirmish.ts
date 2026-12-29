import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameStatus } from "@/game/Game";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionType } from "@/game/action/ActionType";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState, restoreWorldState, validateWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

type Mode="defeat"|"resign"|"default-off"|"campaign"|"restore"|"unknown"|"original-defeated"|"standard-neutral"|"recapture";
export interface ReturnStructureProfile {
    edition?:NpatchEdition;
    global?:"omitted"|"yes"|"no";
    standard?:boolean;
    unmarkedPlain?:boolean;
    lethal?:boolean;
}
export function returnStructuresSkirmish(mode:Mode="defeat",restoreFrom?:any,profile:ReturnStructureProfile={}):any {
    const cfg=rules.clone(), ar=art.clone();
    const campaign=mode==="campaign";
    const standard=mode==="standard-neutral"||profile.standard;
    const recapture=mode==="recapture";
    const global=mode!=="default-off";
    cfg.mergeWith(new IniFile(`[General]
${profile.global==="omitted"?"":"ReturnStructures="+(profile.global??(global?"yes":"no"))}
[Countries]
3=LocalAuthority
[Sides]
Civilian=Civilian,LocalAuthority
[LocalAuthority]
Side=Civilian
MultiplayPassive=yes
[BuildingTypes]
1=YARD
2=TECH
3=PLAIN
4=VETO
5=OWNTECH
6=URBAN
7=FOREIGNTECH
[YARD]
Strength=200
Owner=Indigo,Ochre
KeepAlive=yes
[DEPOT]
KeepAlive=yes
[TECH]
Strength=300
Owner=Indigo,Ochre
Capturable=yes
NeedsEngineer=yes
KeepAlive=no
Power=100
[PLAIN]
Strength=250
Owner=Indigo,Ochre
Capturable=yes
KeepAlive=no
${profile.unmarkedPlain?"":"Returnable=yes"}
[VETO]
Strength=200
Owner=Indigo,Ochre
Capturable=yes
NeedsEngineer=yes
KeepAlive=no
Returnable=no
[OWNTECH]
Strength=300
Owner=Indigo,Ochre
Capturable=yes
NeedsEngineer=yes
KeepAlive=no
Returnable=yes
[FOREIGNTECH]
Strength=300
Owner=Indigo,Ochre
Capturable=yes
NeedsEngineer=yes
KeepAlive=no
Returnable=yes
[URBAN]
Strength=200
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=3
CanPassiveAquire=no
KeepAlive=no
[InfantryTypes]
1=SENTRY
[SENTRY]
Strength=100
Armor=steel
Sight=4
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
KeepAlive=no
[VAN]
KeepAlive=no
Turret=yes
Sight=16
ROT=10
Primary=BenchShot
IsSelectableCombatant=yes
CanPassiveAquire=no
CanRetaliate=no
[BenchShot]
Damage=300
ROF=6
Range=18
Speed=100
Projectile=BenchInstant
Warhead=DAMAGE
[BenchInstant]
Inviso=yes
AG=yes`));
    ar.mergeWith(new IniFile("["+["YARD","TECH","PLAIN","VETO","OWNTECH","URBAN","FOREIGNTECH"].join("]\nFoundation=1x1\n[")+"]\nFoundation=1x1\n[SENTRY]"));
    const townA=campaign||standard?"Civilian":"DistrictA",townB=campaign||standard?"Civilian":"DistrictB";
    const buildings=[
        "Blue,DEPOT,256,18,21", "Amber,YARD,256,27,24",
        `${townA},TECH,256,22,21`, `${townB},PLAIN,256,24,19`,
        `${townA},VETO,256,23,23`, "Amber,OWNTECH,256,27,22",
        `${townB},URBAN,256,24,24`, "Blue,FOREIGNTECH,256,20,23",
    ];
    if(recapture) buildings.push("Green,DEPOT,256,29,22");
    const map=new MapFile().fromString(`[Basic]
Name=Neutral district restoration
MultiplayerOnly=${campaign?"no":"yes"}
${campaign?"Player=Blue":""}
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
${recapture?"2=29023":""}
[Houses]
0=Blue
1=Amber
${standard?"":"2=DistrictA\n3=DistrictB"}
[Blue]
Country=Indigo
PlayerControl=yes
[Amber]
Country=Ochre
[DistrictA]
Country=LocalAuthority
[DistrictB]
Country=LocalAuthority
[Structures]
${buildings.map((o,i)=>i+"="+o+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n")}
[Infantry]
0=Amber,MECHANIC,256,23,21,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,24,20,1,Guard,0,None,0,0,0,0
2=Amber,MECHANIC,256,23,24,1,Guard,0,None,0,0,0,0
3=Amber,MECHANIC,256,21,23,1,Guard,0,None,0,0,0,0
4=Amber,SENTRY,256,25,24,1,Guard,0,None,0,0,0,0
5=Amber,SENTRY,256,24,25,1,Guard,0,None,0,0,0,0
${recapture?"6=Blue,MECHANIC,256,21,20,1,Guard,0,None,0,0,0,0\n7=Blue,SENTRY,256,22,24,1,Guard,0,None,0,0,0,0":""}
${campaign?"[Units]\n0=Blue,VAN,256,19,19,0,Guard,None,0,0,0,0\n1=Amber,VAN,256,26,26,0,Guard,None,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Return structures,fixture.ini,standard,yes"),()=>cfg);
    const humans=(recapture?["Blue","Amber","Green"]:["Blue","Amber"]).map((name,i)=>({name,countryId:i%2,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:2000,unitCount:0,maxSlots:humans.length,shortGame:true,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[],isCampaign:campaign} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",profile.edition);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const controller=(owner:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();
        // The receiver is Blue for both streams: Amber's genuine resign is a
        // remote-player action as it would be processed on this local peer.
        new ActionFactoryReg().register(factory,game,blue.name);
        const remoteCampaignActor=campaign&&owner!==blue;
        // This authored two-house qualification drives the scripted enemy
        // through an explicit remote actor turn stream, never through the
        // local-only solo campaign UI. Do not install a local selection sink
        // on the synthetic remote turn manager.
        const input=remoteCampaignActor?{dequeueAll:()=>queue.dequeueAll()}:queue;
        const turns=new SoloPlayTurnManager(game,owner,input,undefined,{recordActions(){}});
        turns.init();
        const api=new ActionsApi(game as any,factory,queue,owner);
        const orderUnits=(unitIds:number[],orderType:OrderType,targetId:number)=>{
            if(!remoteCampaignActor){api.orderUnits(unitIds,orderType,targetId);return;}
            if((orderType!==OrderType.Capture&&orderType!==OrderType.Occupy)||
                !game.getWorld().hasObjectId(targetId))throw Error("Unsupported synthetic remote campaign order");
            const playerId=game.getPlayerNumber(owner);
            if(game.getPlayer(playerId)!==owner)throw Error("Remote actor identity mismatch");
            const target=game.getObjectById(targetId);
            // Same normal selection/order operands, serialized and decoded
            // through the production action factory with canonical actor slot
            // just as replay records are. The remote turn still runs all
            // normal ownership/order validation and ticks.
            const emit=(actionType:ActionType,configure:(action:any)=>void)=>{
                const outgoing=factory.create(actionType);outgoing.player=owner;configure(outgoing);
                const record={tick:game.currentTick,playerId,actionType,data:outgoing.serialize()};
                const incoming=factory.create(record.actionType);incoming.unserialize(record.data);
                incoming.player=game.getPlayer(record.playerId);
                queue.push(incoming);
            };
            emit(ActionType.SelectUnits,a=>a.unitIds=unitIds);
            emit(ActionType.OrderUnits,a=>{
                a.orderType=orderType;a.target=game.createTarget(target,target.tile);
            });
        };
        return {turns,api,orderUnits};
    };
    const b=controller(blue),a=controller(amber);let active=a;
    const tick=()=>active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());
    const step=(n:number)=>{for(let i=0;i<n&&game.status!==GameStatus.Ended;i++)tick();};
    const objects=new Map(game.world.getAllObjects().filter(o=>o.isBuilding()).map(o=>[o.name,o]));
    const get=(name:string)=>{const o=objects.get(name) as any; if(!o)throw Error("Missing "+name); return o;};
    const targets=["TECH","PLAIN","VETO","OWNTECH","URBAN","FOREIGNTECH"];
    const inspect=()=>Object.fromEntries(targets.map(name=>{
        const o=get(name);
        return [name,{alive:game.world.hasObjectId(o.id)&&!o.isDestroyed,
            house:o.isDestroyed?null:o.owner.houseName??o.owner.country?.id??o.owner.name,
            index:o.initialReturnOwnerIndex??null,country:o.owner.country?.id,
            occupants:o.garrisonTrait?.getOccupantCount()??0,
            operational:!o.isDestroyed && o.poweredTrait?.isPoweredOn?.()===true}];
    }));
    const capture=(obj:any)=>{
        const engineer=amber.getOwnedObjects().filter(o=>o.name==="MECHANIC")
            .sort((x:any,y:any)=>Math.hypot(x.tile.rx-obj.tile.rx,x.tile.ry-obj.tile.ry)-
                Math.hypot(y.tile.rx-obj.tile.rx,y.tile.ry-obj.tile.ry))[0];
        if(!engineer)throw Error("No engineer");
        a.orderUnits([engineer.id],OrderType.Capture,obj.id);
        for(let i=0;i<200&&obj.owner!==amber;i++)tick();
        if(obj.owner!==amber)throw Error("Capture failed "+obj.name);
    };
    const finish=()=>{
        if(campaign||mode==="defeat"||profile.lethal) {
            active=b;
            const gun=blue.getOwnedObjects().find(o=>o.name==="VAN") as any;
            if(!gun)throw Error("No human attack unit");
            const targets=[...amber.getOwnedObjects().filter(o=>o.name==="VAN"),get("YARD")];
            for(const target of targets) {
                b.api.orderUnits([gun.id],OrderType.Attack,target.id);
                for(let i=0;i<250&&!target.isDestroyed&&game.status!==GameStatus.Ended;i++)tick();
                if(!target.isDestroyed)throw Error("Defeat attack failed "+target.name);
            }
            step(30);
        } else {
            active=a;a.api.quitGame();tick();step(30);
        }
        return {after:inspect(),defeated:amber.defeated,resigned:amber.resigned,
            survivingOccupants:amber.getOwnedObjects(true).filter(o=>o.name==="SENTRY").length,
            survivingOccupantObjects:game.world.getAllObjects().filter(o=>o.name==="SENTRY").length,
            blueDefeated:blue.defeated,finalHash:game.getHash(),finalTick:game.currentTick};
    };
    try {
        active=a;step(30);
        const initial=inspect();
        const roster=game.getAllPlayers().map(p=>({name:p.name,house:p.houseName,country:p.country?.id,index:p.playerListIndex,passive:p.country?.isMultiplayerPassive}));
        for(const name of ["TECH","PLAIN","VETO","FOREIGNTECH"])capture(get(name));
        const sentries=amber.getOwnedObjects().filter(o=>o.name==="SENTRY");
        for(const sentry of sentries) {
            a.orderUnits([sentry.id],OrderType.Occupy,get("URBAN").id);
            for(let i=0;i<150&&!get("URBAN").garrisonTrait.getOccupantsInEntryOrder().includes(sentry);i++)tick();
            if(!get("URBAN").garrisonTrait.getOccupantsInEntryOrder().includes(sentry))throw Error("Occupy failed");
        }
        const before=inspect();
        if(mode==="restore") {
            const settledTrace=()=>{const rows=[];for(let i=0;i<8;i++){tick();rows.push({tick:game.currentTick,hash:game.getHash(),buildings:inspect(),radar:(captureExtensionState(game) as any).radarState??null});}return rows;};
            const worldBoundary={tick:game.currentTick,hash:game.getHash(),radar:(captureExtensionState(game) as any).radarState??null};
            if(restoreFrom) {
                const first=get("TECH"), second=get("PLAIN");
                const correct=first.initialReturnOwnerIndex;
                const beforeHash=first.getHash();
                step(5); // displace the real global radar cadence as well as provenance
                const displacedWorld={tick:game.currentTick,hash:game.getHash(),radar:(captureExtensionState(game) as any).radarState??null};
                first.initialReturnOwnerIndex=second.initialReturnOwnerIndex; // displace same-country house
                const displaced=first.initialReturnOwnerIndex,displacedHash=first.getHash();
                const invalid=JSON.parse(JSON.stringify(restoreFrom.world));
                invalid.objects.find((o:any)=>o.id===first.id).core.initialReturnOwnerIndex=9999;
                let rejected=false;try{validateWorldState(invalid);}catch{rejected=true;}
                restoreWorldState(game,restoreFrom.world,{strict:true,
                    unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,restoreFrom.extension,{strict:true,superWeaponWorld:game});
                const restoredWorld={tick:game.currentTick,hash:game.getHash(),radar:(captureExtensionState(game) as any).radarState??null};
                const snapshotExact=JSON.stringify(captureWorldState(game))===JSON.stringify(restoreFrom.world)&&JSON.stringify(captureExtensionState(game))===JSON.stringify(restoreFrom.extension);
                const restoredIndex=first.initialReturnOwnerIndex,hashRestored=first.getHash()===beforeHash;
                const trace=settledTrace();
                return {initial,roster,before,correct,displaced,restored:restoredIndex,
                    hashDisplaced:beforeHash!==displacedHash,hashRestored,rejected,worldBoundary,displacedWorld,restoredWorld,snapshotExact,trace,...finish()};
            }
            const checkpoint=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
            const trace=settledTrace();
            return {initial,roster,before,worldBoundary,trace,...finish(),restored:returnStructuresSkirmish("restore",checkpoint,profile)};
        }
        // Explicit fail-closed controls: no ordinary action can make a passive
        // map owner defeated or lose a provenance field. Deliberately induce
        // only that edge before genuine departing-player resignation.
        if(mode==="unknown")get("TECH").initialReturnOwnerIndex=null;
        if(mode==="original-defeated")game.getAllPlayers().find(p=>p.houseName==="DistrictA")!.defeated=true;
        const result={initial,roster,before,...finish()};
        if(recapture) {
            if(game.status===GameStatus.Ended)throw Error("Third combatant must keep match open");
            active=b;
            const eng=blue.getOwnedObjects().find(o=>o.name==="MECHANIC");
            b.api.orderUnits([eng.id],OrderType.Capture,get("TECH").id);
            for(let i=0;i<200&&get("TECH").owner!==blue;i++)tick();
            if(get("TECH").owner!==blue)throw Error("Recapture failed");
            const sentry=blue.getOwnedObjects().find(o=>o.name==="SENTRY") as any;
            b.api.orderUnits([sentry.id],OrderType.Occupy,get("URBAN").id);
            for(let i=0;i<200&&!get("URBAN").garrisonTrait.getOccupantsInEntryOrder().includes(sentry);i++)tick();
            if(!get("URBAN").garrisonTrait.getOccupantsInEntryOrder().includes(sentry))throw Error("Reoccupation failed");
            const afterRecapture=inspect();
            b.api.orderUnits([get("URBAN").id],OrderType.DeploySelected);
            step(40);
            return {...result,afterRecapture,afterExit:inspect(),egressed:sentry.isSpawned&&!sentry.isDestroyed};
        }
        return result;
    } finally {a.turns.dispose();b.turns.dispose();game.dispose();}
}
