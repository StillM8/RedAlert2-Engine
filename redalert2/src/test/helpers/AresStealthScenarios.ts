import {SpeedType} from "@/game/type/SpeedType";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {QueueStatus,QueueType} from "@/game/player/production/ProductionQueue";
import {PowerupType} from "@/game/type/PowerupType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";

export type StealthProfile="ordinary"|"npatch"|"phobos"|"mixed";
export type StealthTag="yes"|"no"|"malformed"|"omitted"|"list";
const editions=(profile:StealthProfile):[NpatchEdition,PhobosEdition]=>[
    profile==="npatch"||profile==="mixed"?"extended-169":"none",
    profile==="phobos"||profile==="mixed"?"0.4.0.2":"none",
];
const tag=(name:string,value:StealthTag)=>value==="omitted"?"":value==="list"?`${name}[]=yes\n${name}[]=no`:`${name}=${value}`;
const mapHeader=`[Basic]
Name=Authored stealth conditions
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
1=26026`;
const structure=(i:number,owner:string,name:string,x:number,y:number)=>`${i}=${owner},${name},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`;
function start(config:IniFile,graphics:IniFile,mapText:string,profile:StealthProfile) {
    const [np,ph]=editions(profile);
    const f=startAuthoredNpatchSkirmish(config,new MapFile().fromString(mapText),np,graphics,false,ph,2000);
    const {game,local,turns}=f;
    if(game.rules.npatchEdition!==np||game.rules.phobosEdition!==ph) throw Error("Exact authored stealth profile mismatch");
    const tick=()=>{if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Actual authored stealth turn refused");};
    const advance=(n:number)=>{for(let i=0;i<n;i++)tick();};
    const wait=(predicate:()=>boolean,label:string,limit=600)=>{
        for(let i=0;i<limit&&!predicate();i++)tick();
        if(!predicate())throw Error(`Authored ${label} not reached at tick ${game.currentTick}`);
    };
    const get=(name:string):any=>{
        const o=local.getOwnedObjects(true).find(o=>o.name===name);
        if(!o||!o.isSpawned||o.isDestroyed)throw Error(`Missing actual live ${name}`);
        return o;
    };
    const cloakEvents:{id:number,tick:number,active:boolean}[]=[];
    game.events.subscribe(EventType.ObjectCloakChange,(e:any)=>{
        if(e.target.owner===local) cloakEvents.push({id:e.target.id,tick:game.currentTick,active:e.target.cloakableTrait.isCloaked()});
    });
    const sample=(o:any)=>({tick:game.currentTick,id:o.id,active:o.cloakableTrait?.isCloaked()===true,
        spawned:o.isSpawned,hp:o.healthTrait.getHitPoints(),tile:[o.tile.rx,o.tile.ry],hash:game.getHash()});
    const close=()=>{turns.dispose();game.dispose();};
    return {...f,tick,advance,wait,get,cloakEvents,sample,close};
}

/** Real map building begins powered, player sells the actual producer, then
 * buys and places a replacement through ordinary production/placement. */
export function runPoweredCloak(tagValue:StealthTag,profile:StealthProfile="ordinary") {
    const config=rules.clone().mergeWith(new IniFile(`[General]
CloakDelay=0.01
BuildSpeed=0.01
MaximumQueuedObjects=5
MultipleFactory=1
RefundPercent=50%
LowPowerPenaltyModifier=1
MinLowPowerProductionSpeed=0.25
MaxLowPowerProductionSpeed=0.9
Degrade.Enabled=no
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
TechLevel=-1
[BuildingTypes]
1=GEN
2=STEALTHPOST
[GEN]
Strength=250
Armor=steel
Owner=Indigo,Ochre
Power=400
Cost=100
TechLevel=1
BaseNormal=yes
Adjacent=8
BuildCat=Tech
[STEALTHPOST]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Power=-100
Powered=yes
Cloakable=yes
${tag("Cloakable.Powered",tagValue)}
TechLevel=-1
`));
    const graphics=art.clone().mergeWith(new IniFile("[GEN]\nFoundation=1x1\n[STEALTHPOST]\nFoundation=1x1"));
    const f=start(config,graphics,`${mapHeader}\n[Structures]\n${structure(0,"Blue","DEPOT",20,22)}\n${structure(1,"Blue","GEN",19,21)}\n${structure(2,"Blue","STEALTHPOST",20,20)}\n${structure(3,"Amber","DEPOT",27,22)}`,profile);
    const {game,local,actions,get,advance,wait,sample,cloakEvents,close}=f;
    try {
        const post=get("STEALTHPOST"),plant=get("GEN");
        if(!post.poweredTrait?.isPoweredOn()||!post.cloakableTrait||local.powerTrait.isLowPower())throw Error("Initial powered cloak prerequisite missing");
        const read=()=>({...sample(post),powered:post.poweredTrait.isPoweredOn(),low:local.powerTrait.isLowPower(),credits:local.credits});
        wait(()=>post.cloakableTrait.isCloaked(),"initial self-cloak",90);
        const initial=read();
        actions.sellBuilding(plant.id);
        wait(()=>!game.world.hasObjectId(plant.id)&&local.powerTrait.isLowPower(),"sold producer / low power");
        advance(25);const low=read(),eventsAfterLoss=cloakEvents.filter(e=>e.id===post.id).map(e=>e.active);
        const beforePaid=local.credits,rule=game.rules.getObject("GEN",ObjectType.Building),q=local.production.getQueue(QueueType.Structures);
        if(!local.production.getAvailableObjects().includes(rule))throw Error("Paid recovery producer unavailable");
        actions.queueForProduction(QueueType.Structures,ObjectType.Building,"GEN",1);
        wait(()=>q.status===QueueStatus.Ready,"paid producer ready");
        const tile=game.map.tiles.getByMapCoords(21,22);
        if(!game.getConstructionWorker(local).canPlaceAt("GEN",tile))throw Error("Paid power recovery cell invalid");
        actions.placeBuilding("GEN",tile.rx,tile.ry);advance(1);
        const recovery=get("GEN");
        wait(()=>post.poweredTrait.isPoweredOn()&&!local.powerTrait.isLowPower(),"restored real power");
        wait(()=>post.cloakableTrait.isCloaked(),"recovered cloak",90);
        advance(10);const restored=read();
        return {initial,low,restored,eventsAfterLoss,events:cloakEvents.filter(e=>e.id===post.id),
            paid:{before:beforePaid,after:local.credits,newId:recovery.id,oldId:plant.id,purchaseValue:recovery.purchaseValue,queue:q.currentSize}};
    } finally {close();}
}

/** Ordinary infantry deploy and undeploy by the real player Action10 order,
 * not by writing stance, cloak or cooldown. The same actual actor is retained. */
export function runDeployedCloak(tagValue:StealthTag,profile:StealthProfile="ordinary") {
    const config=rules.clone().mergeWith(new IniFile(`[General]
CloakDelay=0.01
[InfantryTypes]
1=STEALTHFOOT
[STEALTHFOOT]
Strength=120
Armor=none
Cost=100
TechLevel=-1
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=6
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Deployer=yes
Cloakable=yes
${tag("Cloakable.Deployed",tagValue)}
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[STEALTHFOOT]"));
    const f=start(config,graphics,`${mapHeader}\n[Structures]\n${structure(0,"Blue","DEPOT",20,20)}\n${structure(1,"Amber","DEPOT",27,22)}\n[Infantry]\n0=Blue,STEALTHFOOT,256,22,22,1,Guard,0,None,0,0,0,0`,profile);
    const {game,actions,get,advance,wait,sample,cloakEvents,close}=f;
    try {
        const actor=get("STEALTHFOOT");
        if(!actor.isInfantry()||!actor.deployerTrait||!actor.cloakableTrait||actor.deployerTrait.isDeployed())throw Error("Infantry self-cloak deployment setup invalid");
        const deployEvents:{id:number,tick:number,deployed:boolean}[]=[];
        game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{
            if(e.unit===actor)deployEvents.push({id:actor.id,tick:game.currentTick,deployed:actor.deployerTrait.isDeployed()});
        });
        const read=()=>({...sample(actor),deployed:actor.deployerTrait.isDeployed()});
        advance(25);const initial=read();
        const deploy=(n:number,deployed:boolean)=>{
            actions.orderUnits([actor.id],OrderType.DeploySelected);
            wait(()=>deployEvents.length===n&&actor.deployerTrait.isDeployed()===deployed,"real infantry deployment event",120);
            advance(25);return read();
        };
        const deployed=deploy(1,true),undeployed=deploy(2,false),redeployed=deploy(3,true);
        return {initial,deployed,undeployed,redeployed,deployEvents,events:cloakEvents.filter(e=>e.id===actor.id)};
    } finally {close();}
}

/** Ground Drive/Track or Wheel vehicle performs an ordinary Move order. Observe
 * a physical tile change and consecutive real moving ticks, then settle. */
export function runCloakStop(tagValue:StealthTag,profile:StealthProfile="ordinary",selfCloak=true,extra:"none"|"cursor"|"conversion"="none",wheel=false) {
    const config=rules.clone().mergeWith(new IniFile(`[General]
CloakDelay=0.01
[VehicleTypes]
1=STEALTHDRIVE
${extra==="conversion"?"2=STEALTHALT":""}
[STEALTHDRIVE]
Strength=150
Armor=steel
Cost=100
TechLevel=-1
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=8
SpeedType=${wheel?"Wheel":"Track"}
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Cloakable=${selfCloak?"yes":"no"}
${tag("CloakStop",tagValue)}
${extra==="cursor"?"Cursor.Move=Move":extra==="conversion"?"Convert.Script=STEALTHALT":""}
CanPassiveAquire=no
CanRetaliate=no
MoveToShroud=yes
${extra==="conversion"?`[STEALTHALT]
Strength=150
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=8
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}`:""}
[Clear]
Track=100%
${wheel?"Wheel=100%\n":""}Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[STEALTHDRIVE]\nVoxel=yes"+(extra==="conversion"?"\n[STEALTHALT]\nVoxel=yes":"")));
    const f=start(config,graphics,`${mapHeader}\n[Structures]\n${structure(0,"Blue","DEPOT",20,20)}\n${structure(1,"Amber","DEPOT",27,22)}\n[Units]\n0=Blue,STEALTHDRIVE,256,22,22,0,Guard,None,0,0,0,0,0,0`,profile);
    const {actions,get,advance,tick,sample,cloakEvents,close}=f;
    try {
        const actor=get("STEALTHDRIVE");
        if(!actor.isVehicle()||!actor.moveTrait||actor.rules.cloakable!==selfCloak||actor.rules.speedType!==(wheel?SpeedType.Wheel:SpeedType.Track))throw Error("Ordinary cloak move setup invalid");
        const parsedStop=actor.rules.aresCloakStop,hasUnrelatedUnitPayload=actor.rules.aresUnit!==undefined,
            hasUnrelatedTiberiumTrait=!!actor.aresTiberiumTrait;
        if(tagValue==="list"&&!Array.isArray(actor.rules.ini.get("CloakStop")))throw Error("Actual repeated CloakStop list not parsed as non-scalar");
        if(extra==="cursor"&&actor.rules.aresAntaresType?.cursor.move!=="Move")throw Error("Actual unrelated cursor declaration missing");
        if(extra==="conversion"&&(!actor.aresConvertTrait||actor.rules.aresAntaresType?.convert.script!=="STEALTHALT"||
            !f.game.rules.hasObject("STEALTHALT",ObjectType.Vehicle)))throw Error("Actual registered script-conversion control missing");
        advance(25);
        const read=()=>({...sample(actor),moving:actor.moveTrait.isMoving(),tasks:actor.unitOrderTrait.hasTasks()});
        const initial=read(),goal:[number,number]=[26,22];
        actions.orderUnits([actor.id],OrderType.Move,...goal);
        const timeline:ReturnType<typeof read>[]=[];
        for(let i=0;i<400;i++){
            tick();const r=read();timeline.push(r);
            if(r.tile[0]===goal[0]&&r.tile[1]===goal[1]&&!r.moving&&!r.tasks)break;
        }
        const arrival=read();
        if(arrival.tile[0]!==goal[0]||arrival.tile[1]!==goal[1]||arrival.moving||arrival.tasks)throw Error("Ordinary move never arrived");
        const settledMoving=timeline.filter((r,i)=>r.moving&&i>0&&timeline[i-1].moving);
        if(settledMoving.length<2||!settledMoving.some(r=>r.tile[0]!==initial.tile[0]||r.tile[1]!==initial.tile[1]))throw Error("No physical moving witness");
        advance(25);const settled=read();
        return {initial,arrival,settled,moving: settledMoving,events:cloakEvents.filter(e=>e.id===actor.id),hasCloakTrait:!!actor.cloakableTrait,
            parsedStop,hasUnrelatedUnitPayload,hasUnrelatedTiberiumTrait};
    } finally {close();}
}

/** The inherited stock CreateCrate trigger (action108, cloak selector3)
 * makes one real generated crate. An ordinary Move picks it up and the
 * real crate dispatcher reports its actual selected/fallback powerup. */
export function runCloakCrate(pickerTag:StealthTag,nearTag:StealthTag,profile:StealthProfile="ordinary") {
    const config=rules.clone().mergeWith(new IniFile(`[General]
CloakDelay=0.01
[VehicleTypes]
1=CRATEPICKER
2=CRATENEIGHBOR
[CRATEPICKER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=8
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Cloakable=no
${tag("Cloakable.Allowed",pickerTag)}
CanPassiveAquire=no
CanRetaliate=no
MoveToShroud=yes
[CRATENEIGHBOR]
Strength=210
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=8
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Cloakable=no
${tag("Cloakable.Allowed",nearTag)}
CanPassiveAquire=no
CanRetaliate=no
[CrateRules]
CrateMaximum=8
CrateMinimum=0
CrateRadius=6
CrateRegen=20
CrateImg=TileOverlay0
WaterCrateImg=TileOverlay0
RandomCrateMoney=0
[Powerups]
Money=100,<none>,no,460
Cloak=100,<none>,no,0
[TileOverlay0]
Crate=yes
Land=Clear
[Clear]
Track=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[CRATEPICKER]\nVoxel=yes\n[CRATENEIGHBOR]\nVoxel=yes\n[TileOverlay0]"));
    const f=start(config,graphics,`${mapHeader}\n2=24024\n[Structures]\n${structure(0,"Blue","DEPOT",20,20)}\n${structure(1,"Amber","DEPOT",27,22)}\n[Units]\n0=Blue,CRATEPICKER,256,22,22,0,Guard,None,0,0,0,0,0,0\n1=Blue,CRATENEIGHBOR,256,25,24,0,Guard,None,0,0,0,0,0,0\n[Tags]\nCRATES=0,Authored cloak crate,CRATES\n[Triggers]\nCRATES=Blue,<none>,Authored cloak crate,0,1,1,1,0\n[Events]\nCRATES=1,13,0,1\n[Actions]\nCRATES=1,108,0,3,0,0,0,0,C`,profile);
    const {game,local,actions,get,advance,wait,sample,cloakEvents,close}=f;
    try {
        const picker=get("CRATEPICKER"),near=get("CRATENEIGHBOR");
        if(picker.cloakableTrait||near.cloakableTrait)throw Error("Cloak crate starts with two uncloaked unbonused units");
        const pickups:{type:number;source:number;credits:number;tile:number[];tick:number}[]=[];
        game.events.subscribe(EventType.CratePickup,(e:any)=>{
            if(e.player===local)pickups.push({type:e.target.type,source:e.source.id,credits:e.player.credits,tile:[e.tile.rx,e.tile.ry],tick:game.currentTick});
        });
        const crates=()=>game.world.getAllObjects().filter(o=>o.isOverlay()&&(o as any).rules.crate);
        wait(()=>crates().length===1,"scripted cloak crate",100);
        const crate=crates()[0],crateId=crate.id,cell:[number,number]=[crate.tile.rx,crate.tile.ry];
        if(game.crateGeneratorTrait.peekInsideCrate(crate)!==PowerupType.Cloak)throw Error("Actual generated crate not authored cloak");
        const before={credits:local.credits,picked:local.cratesPickedUp,otherCredits:game.getPlayerByName("Amber").credits,picker:sample(picker),near:sample(near)};
        actions.orderUnits([picker.id],OrderType.Move,...cell);
        wait(()=>pickups.length===1,"ordinary actual cloak crate pickup",300);
        advance(25);
        const after={credits:local.credits,picked:local.cratesPickedUp,otherCredits:game.getPlayerByName("Amber").credits,picker:sample(picker),near:sample(near),
            pickerTrait:!!picker.cloakableTrait,nearTrait:!!near.cloakableTrait};
        return {crateId,cell,before,after,pickups,removed:!game.world.hasObjectId(crateId)&&!crates().length,
            events:cloakEvents.filter(e=>e.id===picker.id||e.id===near.id)};
    } finally {close();}
}
