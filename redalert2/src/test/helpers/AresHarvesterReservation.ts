import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {CombatantSidebarModel} from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { BuildStatus } from "@/game/gameobject/Building";
import { EventType } from "@/game/event/EventType";
import { HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { ReturnOreTask } from "@/game/gameobject/task/harvester/ReturnOreTask";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { uint8ArrayToBase64String } from "@/util/string";
import { art,rules } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const reservationCases=["ground-default","ground-high","chrono-default","chrono-high","chrono-low",
    "ground-inverse-default","chrono-inverse-default","chrono-inverse-high"] as const;
type Case=typeof reservationCases[number];
const orePos=[31,25] as const;
// Author one ore cell in the normal 512x512 overlay packs, not as seeded
// cargo or a fake terrain object. Every 8K chunk is a genuine Format5/80
// packet, using fill runs and a one-byte literal for the edited cell.
function oneOverlayPack(base:number,value:number){
    const index=orePos[0]+512*orePos[1],bytes:number[]=[];
    for(let i=0;i<32;i++){
        const packet:number[]=[];
        const fill=(count:number)=>{if(count)packet.push(0xfe,count&255,count>>8,base);};
        const local=index-i*8192;
        if(local>=0&&local<8192){fill(local);packet.push(0x81,value);fill(8191-local);}
        else fill(8192);
        packet.push(0x80);
        bytes.push(packet.length&255,packet.length>>8,0,32,...packet);
    }
    return uint8ArrayToBase64String(Uint8Array.from(bytes));
}
export function harvesterReservationSkirmish(mode:Case,two=false,purchase?:{phobos:boolean,allow:boolean},queueProbe?:{distance:2|20;blockStaging?:true},saleProbe?:"valid"|"sole"|"alternate"){
    if(saleProbe&&(two||purchase||queueProbe||mode!=="ground-default"))throw Error("Invalid explicit refinery sale fixture");
    if(queueProbe?.blockStaging&&(two||purchase||queueProbe.distance!==2||mode!=="ground-default"))throw Error("Invalid blocked staging fixture mode");
    const chrono=mode.startsWith("chrono"),inverse=mode.includes("inverse");
    const override=mode.endsWith("high")?"Harvester.TooFarDistance=20":mode.endsWith("low")?"Harvester.TooFarDistance=3":"";
    const overlayNames=Array.from({length:26},(_,i)=>`TileOverlay${102+i}`);
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
HarvesterUnit=MINER
HarvesterTooFarDistance=${queueProbe?.distance??(inverse?20:3)}
ChronoHarvTooFarDistance=${inverse?3:20}
RepairRate=1
RepairStep=1
RepairPercent=20%
[BuildingTypes]
1=REF
[REF]
Strength=1000
Cost=1000
Owner=Indigo,Ochre
Refinery=yes
NumberOfDocks=1
NumberImpassableRows=3
Sight=16
Image=REFIMAGE
[VehicleTypes]
1=MINER
2=SERVICE
[SERVICE]
Strength=500
Cost=200
Owner=Indigo,Ochre
TechLevel=1
Sight=12
Speed=6
ROT=12
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Dock=REF
[MINER]
Strength=300
Cost=800
Owner=Indigo,Ochre
TechLevel=1
Sight=12
Speed=6
ROT=12
SpeedType=Track
MovementZone=Normal
Harvester=yes
Teleporter=${chrono?"yes":"no"}
Locomotor=${chrono?"{4A582747-9839-11d1-B709-00A024DDAFD1}":"{4A582741-9839-11d1-B709-00A024DDAFD1}"}
${override}
Storage=2
Dock=REF
[AI]
TiberiumNearScan=5
TiberiumFarScan=18
[Tiberiums]
0=AuthoredOre
1=AuthoredGems
[AuthoredOre]
Value=25
[AuthoredGems]
Value=50
[Clear]
Track=100%
Wheel=100%
[Tiberium]
Track=100%
Wheel=100%
[OverlayTypes]
${overlayNames.map((name,i)=>`${102+i}=${name}`).join("\n")}
${overlayNames.map(name=>`[${name}]\nTiberium=yes\nLand=Tiberium`).join("\n")}`));
    // The independent synthetic rules omit RefundPercent (default zero),
    // and a zero quote intentionally prevents the entire sell lifecycle.
    // Author an ordinary refundable sale only in the two sale probes.
    if(saleProbe==="sole"||saleProbe==="alternate")cfg.mergeWith(new IniFile("[General]\nRefundPercent=50%"));
    if(purchase)cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.08
[BuildingTypes]
2=BARR
[BARR]
Strength=300
Cost=100
Owner=Indigo,Ochre
Factory=InfantryType
FactoryPlant=yes
InfantryCostBonus=0.5
FactoryPlant.AllowTypes=${purchase.allow?"TRADER":"MINER"}
[InfantryTypes]
1=TRADER
[TRADER]
Strength=100
Cost=80
TechLevel=1
Prerequisite=BARR
Owner=Indigo,Ochre
Speed=6
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}`));
    if(purchase)graphics.mergeWith(new IniFile("[BARR]\nFoundation=1x1\n[TRADER]"));
    graphics.mergeWith(new IniFile(`[REFIMAGE]
Foundation=4x3
DockingOffset0=256,0,0${queueProbe?"\nQueueingCell=-1,1":""}
[MINER]
Voxel=yes
[SERVICE]
Voxel=yes
${overlayNames.map(name=>`[${name}]`).join("\n")}`));
    const map=new MapFile().fromString(`[Basic]
Name=Refinery art unload
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${oneOverlayPack(255,102)}
[OverlayDataPack]
1=${oneOverlayPack(0,8)}
[Waypoints]
0=25025
1=37037
[Structures]
0=Blue,REF,256,25,28,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
${purchase?"3=Blue,BARR,256,33,32,0,None,0,0,1,Guard,0,0,0,0,0":""}
${two||saleProbe==="alternate"?"2=Blue,REF,256,39,30,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Blue,MINER,256,31,26,0,Guard,None,0,0,0,0,0
${two?"1=Blue,SERVICE,256,28,29,0,Guard,None,0,0,0,0,0":""}${queueProbe?.blockStaging?"2=Blue,SERVICE,256,28,31,0,Guard,None,0,0,0,0,0\n3=Blue,SERVICE,256,29,30,0,Guard,None,0,0,0,0,0\n4=Blue,SERVICE,256,29,29,0,Guard,None,0,0,0,0,0\n5=Blue,SERVICE,256,29,28,0,Guard,None,0,0,0,0,0\n6=Blue,SERVICE,256,28,27,0,Guard,None,0,0,0,0,0":""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,false,purchase?.phobos?"0.4.0.2":"none",purchase?30:1000);
    const refineries=local.getOwnedObjects().filter(o=>o.name==="REF").sort((a,b)=>a.tile.rx-b.tile.rx) as any[];
    const refinery=refineries[0],far=refineries[1],service=local.getOwnedObjects().find(o=>o.name==="SERVICE") as any;
    const miner=local.getOwnedObjects().find(o=>o.name==="MINER") as any;
    const tile=(t:any)=>[t.rx,t.ry];
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const read=()=>({tick:game.currentTick,position:tile(miner.tile),facing:miner.direction,stored:miner.harvesterTrait.getStoredTiberium(),
        state:miner.harvesterTrait.status,docked:refinery.dockTrait.isDocked(miner),occupancy:refinery.isSpawned&&refinery.dockTrait.occupiesDockTile(miner),reserved:refinery.dockTrait.hasReservedDockForUnit(miner),farReserved:!!far?.dockTrait.hasReservedDockForUnit(miner),farDocked:!!far?.dockTrait.isDocked(miner),farOccupancy:!!far?.dockTrait.occupiesDockTile(miner),serviceDocked:!!service&&refinery.dockTrait.isDocked(service),credits:local.credits});
    try{
        if(!miner||!refinery)throw Error("Missing refinery fixture objects");
        const ore=game.world.getAllObjects().find(o=>o.isOverlay()&&(o as any).isTiberium())!;
        if(!ore)throw Error("Authored ore was not mounted");
        const start=read(),raw=tile(ore.tile),nearTile=tile(refinery.dockTrait.getDockTile(0)),farTile=far?tile(far.dockTrait.getDockTile(0)):null;
        const queueOffset=queueProbe?refinery.art.queueingCell:undefined;
        const queueTile=queueOffset?game.map.tiles.getByMapCoords(refinery.tile.rx+queueOffset.x,refinery.tile.ry+queueOffset.y):undefined;
        const range=queueProbe?new RangeHelper(game.map.tileOccupation):undefined;
        const dockTile=refinery.dockTrait.getDockTile(0);
        const islands=queueProbe?(game.map.terrain as any).getIslandIdMap(miner.rules.speedType,false):undefined;
        const startIsland=islands?.get(miner.tile,false);
        const geometry=queueProbe&&queueTile&&queueOffset&&range?{
            offset:[queueOffset.x,queueOffset.y],queue:tile(queueTile),dock:nearTile,
            queueDistance:range.tileDistance(queueTile,dockTile),
            sameIsland:startIsland!==undefined&&islands?.get(queueTile,false)===startIsland,
            inBounds:game.map.mapBounds.isWithinBounds(queueTile),
            passable:game.map.terrain.getPassableSpeed(queueTile,miner.rules.speedType,false,false)>0,
            flat:queueTile.z===0&&queueTile.rampType===0&&!queueTile.onBridgeLandType,
            ownRefinery:refinery.owner===miner.owner,
            dockDistinct:queueTile!==dockTile,
            dockAvailable:refinery.dockTrait.getFirstAvailableDockNumber()===0,
        }:undefined;
        const stageTiles:any[]=[];
        if(queueProbe?.blockStaging&&range&&queueTile){
            const finder=new RadialTileFinder(game.map.tiles,game.map.mapBounds,refinery.tile,refinery.getFoundation(),1,1,
                t=>t!==dockTile&&t!==queueTile&&range.tileDistance(t,dockTile)<=2);
            for(let t=finder.getNextTile();t;t=finder.getNextTile())stageTiles.push(t);
        }
        const stageIds=()=>stageTiles.map(t=>{
            const objects=game.map.tileOccupation.getObjectsOnTile(t).filter((o:any)=>o.isVehicle()&&o.name==="SERVICE"&&o.owner===local&&o.tile===t&&o.isSpawned);
            return objects.length===1?objects[0].id as number:null;
        });
        const initialIds=queueProbe?.blockStaging?stageIds():[];
        const initialBlockers=queueProbe?.blockStaging?stageTiles.map((t,i)=>({position:tile(t),id:initialIds[i]})):undefined;
        type QueueWitness={tick:number,position:number[],stored:number,state:HarvesterStatus,credits:number,freeDock:boolean,reserved:boolean,docked:boolean,occupancy:boolean,returning:boolean,automatic:boolean,host:boolean,children:number,atQueue:boolean,stageBlockerIds?:(number|null)[]};
        const queueTail:QueueWitness[]=[];
        let firstQueue:QueueWitness|undefined, firstDeparture:QueueWitness|undefined;
        tick();tick();if(two)actions.orderUnits([service.id],OrderType.Dock,refinery.id);actions.orderUnits([miner.id],OrderType.Gather,...orePos);
        let maxCargo=0,loaded:any=null,reserved:any=null,paid:any=null,prev=read(),jump:any=null;
        const transitions:any[]=[],unloads:any[]=[];
        const nearDock=refinery.dockTrait;
        const saleQuote=saleProbe&&saleProbe!=="valid"?game.sellTrait.computeRefundValue(refinery):0;
        const saleEvents:{id:number;tick:number;credits:number;spawned:boolean}[]=[];
        if(saleProbe==="sole"||saleProbe==="alternate"){
            if(saleQuote!==500)throw Error("Expected exact authored refinery sale quote 500, received "+saleQuote);
            game.events.subscribe(EventType.ObjectSell,(event:any)=>{
                if(event.target===refinery)saleEvents.push({id:refinery.id,tick:game.currentTick,credits:local.credits,spawned:refinery.isSpawned});
            });
        }
        let saleAdmission:null|{owned:boolean;spawned:boolean;ready:boolean;warped:boolean;unsellable:boolean;quote:number}=null;
        let explicitIssued=false,saleIssued=false,explicitReservation:any=null,sold:any=null,alternateReservation:any=null;
        for(let i=0;i<(saleProbe?1200:600);i++){
            if(two&&game.currentTick===120)actions.orderUnits([service.id],OrderType.Move,27,34);
            tick();const now=read();maxCargo=Math.max(maxCargo,now.stored);
            if(queueProbe){
                const current=miner.unitOrderTrait.getCurrentTask();
                const returning=current instanceof ReturnOreTask;
                const raw=current as any;
                const row:QueueWitness={tick:now.tick,position:now.position,stored:now.stored,state:now.state,credits:now.credits,
                    freeDock:refinery.dockTrait.getFirstAvailableDockNumber()===0,reserved:now.reserved,docked:now.docked,occupancy:now.occupancy,
                    returning:returning&&current.isRunning(),automatic:returning&&raw.explicitOrder===false&&raw.forceTarget===undefined,
                    host:returning&&raw.target===refinery,children:returning?current.children.length:-1,atQueue:miner.tile===queueTile,...(queueProbe.blockStaging?{stageBlockerIds:stageIds()}: {})};
                if(!firstQueue&&row.atQueue&&row.returning&&row.automatic&&row.host&&row.stored===2&&row.freeDock)firstQueue=row;
                if(firstQueue&&!firstDeparture&&!row.atQueue&&row.returning&&row.automatic&&row.host&&row.stored===2)firstDeparture=row;
                queueTail.push(row);if(queueTail.length>120)queueTail.shift();
            }
            if(!loaded&&now.stored===2)loaded=now;
            if(!reserved&&(now.reserved||now.farReserved))reserved=now;
            if(!jump&&Math.hypot(now.position[0]-prev.position[0],now.position[1]-prev.position[1])>1.5)jump={before:prev,after:now};
            if(prev.state!==now.state||prev.reserved!==now.reserved||prev.farReserved!==now.farReserved||prev.serviceDocked!==now.serviceDocked)transitions.push(now);
            if(now.state===HarvesterStatus.Unloading)unloads.push(now);
            if(saleProbe){
                const current=miner.unitOrderTrait.getCurrentTask(),rawTask=current as any;
                if(!explicitIssued&&now.stored===2){
                    actions.orderUnits([miner.id],OrderType.Dock,refinery.id);
                    explicitIssued=true;
                }
                if(explicitIssued&&!explicitReservation&&current instanceof ReturnOreTask&&rawTask.explicitOrder&&rawTask.forceTarget===refinery&&rawTask.target===refinery&&now.reserved&&!now.docked){
                    explicitReservation={...now,host:refinery.id,slot:rawTask.reservedDockNumber};
                    if(saleProbe!=="valid"){
                        saleAdmission={owned:refinery.owner===local,spawned:refinery.isSpawned,ready:refinery.buildStatus===BuildStatus.Ready,
                            warped:refinery.warpedOutTrait.isActive(),unsellable:refinery.rules.unsellable,quote:game.sellTrait.computeRefundValue(refinery)};
                        if(!saleAdmission.owned||!saleAdmission.spawned||!saleAdmission.ready||saleAdmission.warped||saleAdmission.unsellable||saleAdmission.quote!==500)
                            throw Error("Refinery sale not actually eligible "+JSON.stringify(saleAdmission));
                        actions.sellBuilding(refinery.id);
                        saleIssued=true;
                    }
                }
                if(saleIssued&&!sold&&!refinery.isSpawned){
                    sold={...now,disposed:refinery.isDisposed,saleQuote,oldLease:nearDock.captureState()};
                }
                if(sold&&far&&!alternateReservation&&current instanceof ReturnOreTask&&rawTask.target===far&&rawTask.forceTarget===undefined&&now.farReserved){
                    alternateReservation={...now,host:far.id,slot:rawTask.reservedDockNumber,oldLease:nearDock.captureState()};
                }
                const expected= start.credits+(sold?saleQuote:0)+50;
                if(explicitReservation&&(saleProbe==="valid"||sold)&&now.credits>=expected){paid=now;break;}
                if(saleProbe==="sole"&&sold&&now.state===HarvesterStatus.LookingForRefinery&&!(current instanceof ReturnOreTask))break;
            }else if(now.credits>start.credits){paid=now;break;}
            prev=now;
        }
        const postPay:ReturnType<typeof read>[]=[];
        if(queueProbe&&paid){for(let i=0;i<20;i++){tick();postPay.push(read());}}
        let produced:null|{quote:number,committed:number,bankAtOrder:number,bankAfter:number,paid:number,id:number,owner:string,hp:number,birth:number}=null;
        if(purchase){
            if(!paid||paid.credits!==80||start.credits!==30)throw Error("Expected an actual 50 credit deposit before purchase: "+JSON.stringify({paid,start}));
            const q=local.production.getQueue(QueueType.Infantry), item=game.rules.getObject("TRADER",ObjectType.Infantry);
            const quote=new CombatantSidebarModel(local,game).computePurchaseCost(item);
            const units=()=>local.getOwnedObjects().filter(o=>o.name==="TRADER");
            if(q.currentSize!==0||units().length!==0)throw Error("Unexpected prior paid ticket");
            actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"TRADER",1);tick();
            const committed=q.getFirst()?.creditsEach;if(typeof committed!=="number")throw Error("Missing committed paid ticket");
            for(let i=0;i<900&&(!units().length||q.currentSize);i++)tick();
            const body=units()[0];if(!body||units().length!==1||q.status!==QueueStatus.Idle)throw Error("Did not deliver one paid unit");
            produced={quote,committed,bankAtOrder:paid.credits,bankAfter:local.credits,paid:body.purchaseValue,id:body.id,owner:body.owner.name,hp:body.healthTrait.getHitPoints(),birth:game.currentTick};
        }
        const saleResult=saleProbe?{mode:saleProbe,saleIssued,saleQuote,saleAdmission,saleEvents,explicitIssued,explicitReservation,sold,
            alternateReservation,oldLease:nearDock.captureState(),final:read(),nearId:refinery.id,farId:far?.id??null,
            finalForceTarget:(miner.unitOrderTrait.getCurrentTask() as any)?.forceTarget?.id??null}:undefined;
        return {mode,two,...(saleResult?{saleResult}:{}),...(produced?{produced}:{}),...(queueProbe?{queueProbe:{geometry,firstQueue,firstDeparture,tail:queueTail,postPay,...(queueProbe.blockStaging?{initialBlockers}:{})}}:{}),start,raw,teleporter:miner.rules.teleporter,locomotor:miner.rules.locomotor,override:miner.rules.aresAntaresType?.harvester?.tooFarDistance??null,
            general:[game.rules.general.harvesterTooFarDistance,game.rules.general.chronoHarvTooFarDistance],loaded,reserved,jump,paid,final:read(),maxCargo,transitions,
            unload:unloads[0]??null,dockTile:nearTile,farTile,distance:reserved?Math.hypot(reserved.position[0]-(reserved.farReserved?farTile!:nearTile)[0],reserved.position[1]-(reserved.farReserved?farTile!:nearTile)[1]):null};
    }finally{turns.dispose();game.dispose();}
}
