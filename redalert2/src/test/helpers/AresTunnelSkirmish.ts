import { TriggerExecutorFactory } from "@/game/trigger/TriggerExecutorFactory";
import { TriggerActionType } from "@/data/map/trigger/TriggerActionType";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { ObjectType } from "@/engine/type/ObjectType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { EventsApi, ApiEventType } from "@/game/api/EventsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState,restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState,restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { art,rules,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const tunnelCases=["network","blocked","destroy","sell","blocked-sale","restore","land-loss","owner-refusal"] as const;
type Mode=typeof tunnelCases[number];
export function tunnelSkirmish(mode:Mode,checkpoint?:any):any {
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
RefundPercent=50%
${mode==="land-loss"?"BuildSpeed=0.3\n[DEPOT]\nFactory=InfantryType\nPower=100":""}
[TunnelTypes]
0=Route
1=OtherRoute
2=EmptyRoute
[Route]
Passengers=2
MaxSize=2.5
[OtherRoute]
Passengers=1
MaxSize=1
[EmptyRoute]
Passengers=0
MaxSize=4
[BuildingTypes]
1=GATEA
2=GATEB
3=OTHER
4=UNKNOWN
5=INVALID
6=EMPTY
7=BLOCK
[GATEA]
Tunnel=RoUtE
SizeLimit=1
Strength=150
Cost=200
Owner=Indigo,Ochre
Sight=3
[GATEB]
Tunnel=route
SizeLimit=4
Strength=150
Cost=200
Owner=Indigo,Ochre
Sight=3
[OTHER]
Tunnel=OtherRoute
SizeLimit=2
Strength=150
Cost=200
Owner=Indigo,Ochre
[UNKNOWN]
Tunnel=Undeclared
SizeLimit=4
Strength=150
Owner=Indigo,Ochre
[INVALID]
Tunnel=Route
SizeLimit=4
Capturable=yes
Strength=150
Owner=Indigo,Ochre
[EMPTY]
Tunnel=EmptyRoute
SizeLimit=4
Strength=150
Owner=Indigo,Ochre
[BLOCK]
Strength=1000
Owner=Indigo,Ochre
[InfantryTypes]
1=SCOUT
2=RIDER
[SCOUT]
Strength=100
Cost=100
TechLevel=1
Prerequisite=DEPOT
Owner=Indigo,Ochre
Size=1
Speed=6
Sight=4
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[RIDER]
Strength=100
Cost=100
Owner=Indigo,Ochre
Size=1
Speed=6
Sight=4
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=TRUCK
2=HEAVY
3=ATTACKER
4=CARRIER
[TRUCK]
Strength=100
Cost=100
Owner=Indigo,Ochre
Size=2
ROT=10
Speed=5
Sight=4
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[HEAVY]
Strength=100
Cost=100
Owner=Indigo,Ochre
Size=3
ROT=10
Speed=5
Sight=4
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[CARRIER]
Strength=300
Cost=100
Owner=Indigo,Ochre
Size=3
Passengers=2
SizeLimit=2
ROT=10
Speed=5
Sight=4
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[ATTACKER]
Strength=500
Cost=100
Owner=Indigo,Ochre
ROT=15
Speed=5
Sight=20
Turret=yes
Primary=TunnelProbe
CanPassiveAquire=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[TunnelProbe]
Damage=500
ROF=20
Range=20
Speed=100
Projectile=ProbeInstant
Warhead=DAMAGE
[ProbeInstant]
Inviso=yes
AG=yes
AA=no
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile(["GATEA","GATEB","OTHER","UNKNOWN","INVALID","EMPTY","BLOCK"].map(n=>`[${n}]\nFoundation=1x1`).join("\n")+"\n[SCOUT]\n[RIDER]\n[TRUCK]\nVoxel=yes\n[HEAVY]\nVoxel=yes\n[ATTACKER]\nVoxel=yes\n[CARRIER]\nVoxel=yes"));
    const structures=[mode==="land-loss"?"Blue,DEPOT,256,25,28,0,None,0,0,1,Guard,0,0,0,0,0":"Blue,DEPOT,256,21,30,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,DEPOT,256,39,33,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,GATEA,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,GATEB,256,32,25,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,OTHER,256,26,31,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,GATEB,256,36,31,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,UNKNOWN,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,INVALID,256,28,21,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,EMPTY,256,30,21,0,None,0,0,1,Guard,0,0,0,0,0"];
    if(mode==="blocked"||mode==="blocked-sale")for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if(dx||dy)
        structures.push(`Blue,BLOCK,256,${32+dx},${25+dy},0,None,0,0,1,Guard,0,0,0,0,0`);
    const map=new MapFile().fromString(`[Basic]
Name=Authored shared tunnel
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
[Structures]
${structures.map((s,i)=>i+"="+s).join("\n")}
[Units]
0=Blue,TRUCK,256,29,25,0,Guard,None,0,0,0,0,0,0
1=Blue,HEAVY,256,31,27,0,Guard,None,0,0,0,0,0,0
2=Amber,ATTACKER,256,36,27,0,Guard,None,0,0,0,0,0,0
${mode==="restore"?"3=Blue,CARRIER,256,28,33,0,Guard,None,0,0,0,0,0,0":""}
[Infantry]
0=Blue,SCOUT,256,24,25,1,Guard,0,None,0,0,0,0
1=Blue,RIDER,256,28,28,1,Guard,0,None,0,0,0,0
2=Amber,SCOUT,256,34,31,1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions:blueApi,turns:blueTurns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const amber=game.getPlayerByName("Amber"),af=new ActionFactory(),aq=new ActionQueue();new ActionFactoryReg().register(af,game,amber.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,aq,undefined,{recordActions(){}});amberTurns.init();
    const amberApi=new ActionsApi(game as any,af,aq,amber);
    const get=(owner:any,name:string)=>owner.getOwnedObjects(true).find((o:any)=>o.name===name) as any;
    const a=get(blue,"GATEA"),b=get(blue,"GATEB"),other=get(blue,"OTHER"),foreign=get(amber,"GATEB"),unregistered=get(blue,"UNKNOWN"),invalid=get(blue,"INVALID"),empty=get(blue,"EMPTY");
    const scout=get(blue,"SCOUT"),rider=get(blue,"RIDER"),truck=get(blue,"TRUCK"),heavy=get(blue,"HEAVY"),foreignScout=get(amber,"SCOUT"),attacker=get(amber,"ATTACKER"),carrier=get(blue,"CARRIER");
    const passengers=(host:any)=>host.tunnelTrait?.getPassengers().map((u:any)=>u.name)??[];
    const unit=(u:any)=>({id:u.id,spawned:u.isSpawned,limbo:!!u.limboData,destroyed:u.isDestroyed,hp:u.healthTrait?.getHitPoints()??null,marker:u.limboData?.tunnelType??null,tile:[u.tile.rx,u.tile.ry],owned:u.owner.getOwnedObjects(true).includes(u)});
    const read=()=>({tick:game.currentTick,a:passengers(a),b:passengers(b),other:passengers(other),foreign:passengers(foreign),empty:passengers(empty),
        entrances:[a,b,other,foreign,unregistered,invalid,empty].map(h=>!!h.tunnelTrait),scout:unit(scout),truck:unit(truck),rider:unit(rider),heavy:unit(heavy),foreignScout:unit(foreignScout),
        roster:blue.aresTunnelNetworksTrait?.captureState(),foreignRoster:amber.aresTunnelNetworksTrait?.captureState(),carrierHeld:carrier?.transportTrait?.units.map((u:any)=>u.name)??[],blueCredits:blue.credits,
        kills:[amber.getUnitsKilled(ObjectType.Building),amber.getUnitsKilled(ObjectType.Infantry),amber.getUnitsKilled(ObjectType.Vehicle)]});
    const tick=(foreignPlayer=false)=>{const turns=foreignPlayer?amberTurns:blueTurns;turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const step=(n:number,foreignPlayer=false)=>{while(n-->0)tick(foreignPlayer);};
    const enter=(u:any,h:any,foreignPlayer=false)=>{const api=foreignPlayer?amberApi:blueApi;
        api.orderUnits([u.id],OrderType.Occupy,h.id);for(let i=0;i<350&&u.isSpawned;i++)tick(foreignPlayer);step(3,foreignPlayer);return read();};
    const eject=(h:any,foreignPlayer=false)=>{const api=foreignPlayer?amberApi:blueApi;api.orderUnits([h.id],OrderType.DeploySelected);step(12,foreignPlayer);return read();};
    try{
        step(5);const result:any={initial:read()};
        if(mode==="owner-refusal"){
            result.first=enter(scout,a);
            let before=game.getHash();
            game.changeObjectOwner(scout,amber);
            result.occupantRefused={unchanged:game.getHash()===before,owner:scout.owner.name,after:read()};
            // Remove one entrance normally; the final occupied one must not
            // script-transfer and leave the old house's queue orphaned.
            blueApi.sellObject(a.id);for(let i=0;i<300&&a.isSpawned;i++)tick();step(3);
            before=game.getHash();game.changeObjectOwner(b,amber);
            result.entranceRefused={unchanged:game.getHash()===before,owner:b.owner.name,after:read()};
            result.exit=eject(b);
            game.changeObjectOwner(heavy,amber);
            result.stockTransferred=heavy.owner===amber&&amber.getOwnedObjects(true).includes(heavy);
        }else if(mode==="network"){
            result.first=enter(scout,a);
            result.entranceLimit=enter(truck,a);
            result.maxSize=enter(heavy,b);
            result.second=enter(truck,b);
            result.full=enter(rider,b);
            result.unknown=enter(rider,unregistered);
            result.invalid=enter(rider,invalid);
            result.zero=enter(rider,empty);
            result.foreignDenied=enter(rider,foreign);
            result.other=enter(rider,other);
            result.foreign=enter(foreignScout,foreign,true);
            result.exit=eject(b);
            result.reenterTruck=enter(truck,b);
            result.smallExit=eject(a);
            result.otherExit=eject(other);
            result.foreignExit=eject(foreign,true);
        }else if(mode==="blocked"){
            result.first=enter(scout,a);result.blocked=eject(b);result.recovered=eject(a);
        }else if(mode==="blocked-sale"){
            result.first=enter(scout,a);result.blocked=eject(b);
            blueApi.sellObject(a.id);for(let i=0;i<300&&a.isSpawned;i++)tick();step(4);
            result.firstLoss={removed:!a.isSpawned,after:read()};
            blueApi.sellObject(b.id);for(let i=0;i<300&&b.isSpawned;i++)tick();step(4);
            result.lastLoss={removed:!b.isSpawned,after:read()};
        }else{
            result.first=enter(scout,a);result.second=enter(truck,b);
            if(mode==="destroy"||mode==="sell"){
                result.other=enter(rider,other);result.foreign=enter(foreignScout,foreign,true);
            }
            if(mode==="destroy"){
                amberApi.orderUnits([attacker.id],OrderType.Attack,a.id);
                for(let i=0;i<300&&a.isSpawned;i++)tick(true);step(4,true);
                result.firstLoss={removed:!a.isSpawned,after:read()};
                amberApi.orderUnits([attacker.id],OrderType.Attack,b.id);
                for(let i=0;i<300&&b.isSpawned;i++)tick(true);step(4,true);
                result.lastLoss={removed:!b.isSpawned,after:read()};
            }else if(mode==="sell"){
                blueApi.sellObject(a.id);for(let i=0;i<300&&a.isSpawned;i++)tick();step(4);
                result.firstLoss={removed:!a.isSpawned,after:read()};
                blueApi.sellObject(b.id);for(let i=0;i<300&&b.isSpawned;i++)tick();step(4);
                result.lastLoss={removed:!b.isSpawned,after:read()};
            }else if(mode==="land-loss"&&blue.aresTunnelNetworksTrait){
                result.foreign=enter(foreignScout,foreign,true);
                const executor=new TriggerExecutorFactory().create({
                    type:TriggerActionType.DestroyAllLandUnits,params:[0,"Blue"],triggerId:"fixture",index:0
                },{name:"Authored land loss"});
                // Keep the normal BotManager/EventsApi subscriber attached,
                // and observe public destruction events for the held objects.
                const events=new EventsApi(game.events),observed:{target:number,credited:boolean}[]=[];
                events.subscribe(ApiEventType.ObjectDestroy,e=>{
                    if(e.type===ApiEventType.ObjectDestroy)observed.push({target:Number(e.target),credited:!!e.attackerInfo});
                });
                try{executor.execute(game);step(3);}finally{events.dispose();}
                result.lossEvents=observed;
                let captureError:string|null=null;
                try{captureWorldState(game);}catch(e){captureError=String(e);}
                result.landLoss={entrances:[a.isSpawned,b.isSpawned],after:read(),captureError};
                const bank=blue.credits,q=blue.production.getQueue(QueueType.Infantry);
                blueApi.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);tick();
                const accepted=q.currentSize;
                for(let i=0;i<700&&q.currentSize;i++)tick();
                step(8);
                const replacement=get(blue,"SCOUT");
                if(!replacement||!replacement.isSpawned)throw Error("Actual refill infantry did not deliver");
                result.refill={accepted,spent:bank-blue.credits,before:unit(replacement),oldId:scout.id};
                result.refill.after=enter(replacement,a);
                result.refill.held=unit(replacement);
                result.refillExit=eject(b);result.refillReleased=unit(replacement);
            }else if(mode==="restore"&&blue.aresTunnelNetworksTrait){
                result.foreign=enter(foreignScout,foreign,true);
                blueApi.orderUnits([rider.id],OrderType.EnterTransport,carrier.id);
                for(let i=0;i<350&&rider.isSpawned;i++)tick();step(3);
                result.ordinaryTransport=read();
                if(checkpoint){
                    const trait=blue.aresTunnelNetworksTrait,resolveObjectById=(id:number)=>blue.getOwnedObjectById(id as any)??amber.getOwnedObjectById(id as any);
                    trait.restoreState({version:1,networks:[{name:"route",passengers:[truck.id,scout.id]}]},{resolveObjectById});
                    result.displaced=read();result.displacedHash=game.getHash();
                    scout.healthTrait.health=75;
                    result.hiddenHealthHashChanged=game.getHash()!==result.displacedHash;
                    restoreWorldState(game,checkpoint.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                    restoreExtensionState(game,checkpoint.extension,{strict:true,superWeaponWorld:game});
                    result.restored=read();result.recoveredHash=game.getHash();let rejection=0;
                    for(const bad of [
                        {version:1,networks:[{name:"route",passengers:[scout.id,scout.id]}]},
                        {version:1,networks:[{name:"route",passengers:[foreignScout.id]}]},
                        {version:1,networks:[{name:"missing",passengers:[scout.id]}]},
                        {version:1,networks:[]},
                        {version:1,networks:[{name:"route",passengers:[scout.id]}]},
                        {version:1,networks:[{name:"route",passengers:[scout.id,rider.id]}]},
                        {version:1,networks:[{name:"route",passengers:[scout.id,truck.id,rider.id]}]}]){
                        try{trait.restoreState(bad,{resolveObjectById});}catch{rejection++;}
                    }
                    result.invalidRejected=rejection===7&&game.getHash()===result.recoveredHash;
                    const omitTunnelEvidence=(state:any,occupant:any)=>{
                        delete state.limboObjects.find((o:any)=>o.id===occupant.id).limbo.tunnelType;
                        const route=state.players[blue.playerListIndex].traits.find((x:any)=>x.key==="ares-tunnel-networks").state.networks[0];
                        route.passengers=route.passengers.filter((id:number)=>id!==occupant.id);
                    };
                    const preservedCredits=blue.credits,preservedHp=heavy.healthTrait.getHitPoints();
                    const malformed=[
                        (state:any)=>omitTunnelEvidence(state,scout),
                        (state:any)=>{omitTunnelEvidence(state,scout);state.objects.find((o:any)=>o.id===carrier.id).traits.find((t:any)=>t.key==="TransportTrait").state.loadQueueUnitIds.push(scout.id);},
                        (s:any)=>s.players[blue.playerListIndex].traits=s.players[blue.playerListIndex].traits.filter((x:any)=>x.key!=="ares-tunnel-networks"),
                        (s:any)=>delete s.limboObjects.find((o:any)=>o.id===scout.id).limbo.tunnelType,
                        (s:any)=>s.limboObjects.find((o:any)=>o.id===scout.id).ownerIndex=amber.playerListIndex,
                        (s:any)=>s.objects.find((o:any)=>o.id===carrier.id).traits.find((t:any)=>t.key==="TransportTrait").state.heldUnitIds.push(scout.id),
                        (s:any)=>s.players[blue.playerListIndex].traits.find((x:any)=>x.key==="ares-tunnel-networks").state.networks[0].passengers=[scout.id],
                        (s:any)=>s.limboObjects.find((o:any)=>o.id===scout.id).limbo.tunnelType="other",
                        (s:any)=>s.objects.push(s.limboObjects.splice(s.limboObjects.findIndex((o:any)=>o.id===scout.id),1)[0]),
                        (s:any)=>s.players[amber.playerListIndex].traits.find((x:any)=>x.key==="ares-tunnel-networks").state.networks[0].passengers.push(scout.id),
                        // Coherent structural relabels still need actual loaded
                        // tunnel registry/capacity/size/entrance preflight.
                        (s:any)=>{
                            s.players[blue.playerListIndex].traits.find((x:any)=>x.key==="ares-tunnel-networks").state.networks[0].name="undeclared";
                            for(const o of s.limboObjects.filter((o:any)=>[scout.id,truck.id].includes(o.id)))o.limbo.tunnelType="undeclared";
                        },
                        (s:any)=>{
                            s.players[blue.playerListIndex].traits.find((x:any)=>x.key==="ares-tunnel-networks").state.networks[0].name="otherroute";
                            for(const o of s.limboObjects.filter((o:any)=>[scout.id,truck.id].includes(o.id)))o.limbo.tunnelType="otherroute";
                        },
                        (s:any)=>{
                            const queues=s.players[blue.playerListIndex].traits.find((x:any)=>x.key==="ares-tunnel-networks").state.networks;
                            queues[0].passengers=[scout.id];queues.push({name:"otherroute",passengers:[truck.id]});
                            s.limboObjects.find((o:any)=>o.id===truck.id).limbo.tunnelType="otherroute";
                        },
                        (s:any)=>{for(const o of s.objects.filter((o:any)=>[a.id,b.id].includes(o.id)))o.core.isDestroyed=true;},
                        (s:any)=>s.limboObjects.find((o:any)=>o.id===truck.id).type=ObjectType.Building,
                    ];
                    let rejectedWorld=0;
                    for(const mutate of malformed){
                        const bad=JSON.parse(JSON.stringify(checkpoint.world));mutate(bad);
                        // A failed preflight must not mutate unrelated live
                        // credits or an ordinary spawned object's hit points.
                        bad.players[blue.playerListIndex].credits+=37;
                        bad.objects.find((o:any)=>o.id===heavy.id).core.healthHitPoints=80;
                        try{
                            restoreWorldState(game,bad,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                        }catch{if(game.getHash()!==result.recoveredHash||blue.credits!==preservedCredits||heavy.healthTrait.getHitPoints()!==preservedHp)throw Error("Malformed tunnel roster changed world before rejecting");rejectedWorld++;continue;}
                        throw Error("Malformed world roster unexpectedly accepted");
                    }
                    result.invalidWorldRejected=rejectedWorld===malformed.length&&game.getHash()===result.recoveredHash;
                    result.invalidWorldCount=rejectedWorld;
                    result.exit=eject(b);
                }else{
                    const saved=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
                    result.hash=game.getHash();result.exit=eject(b);result.cold=tunnelSkirmish(mode,saved);
                }
            }
        }
        return result;
    }finally{amberTurns.dispose();blueTurns.dispose();game.dispose();}
}
