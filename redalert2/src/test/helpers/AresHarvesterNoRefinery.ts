import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {HarvesterStatus,canAresHarvestWithoutRefinery} from "@/game/gameobject/trait/HarvesterTrait";
import {TiberiumTrait} from "@/game/gameobject/trait/TiberiumTrait";
import {EventType} from "@/game/event/EventType";
import {uint8ArrayToBase64String} from "@/util/string";
import {art,rules} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";
const orePos=[31,25] as const;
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
export const noRefineryCases=["auto-late","explicit-late","owned-auto","auto-no-refinery","enemy-no-refinery",
    "partial-late","partial-no-refinery","depleted-empty-late","no-ore","manual-stop","manual-stop-resume","manual-stop-active","chrono-late","gem-late","slave-control"] as const;
export type NoRefineryCase=typeof noRefineryCases[number];
export function runHarvesterNoRefinery(mode:NoRefineryCase){
    const owned=mode==="owned-auto",recover=["auto-late","explicit-late","partial-late","depleted-empty-late","manual-stop","manual-stop-resume","manual-stop-active","chrono-late","gem-late"].includes(mode);
    const stop=mode.startsWith("manual-stop"),partial=mode.startsWith("partial"),chrono=mode==="chrono-late",gem=mode==="gem-late",slave=mode==="slave-control";
    const overlayNames=Array.from({length:26},(_,i)=>"TileOverlay"+(102+i));
    const gemNames=Array.from({length:12},(_,i)=>"TileOverlay"+(27+i));
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
HarvesterUnit=MINER
EngineerAlwaysCaptureTech=yes
HarvesterTooFarDistance=20
ChronoHarvTooFarDistance=20
[BuildingTypes]
1=REF
[REF]
Strength=1000
Cost=1000
Owner=Indigo,Ochre
Refinery=yes
Capturable=yes
NumberOfDocks=1
NumberImpassableRows=3
Sight=16
Image=REFIMAGE
[VehicleTypes]
1=MINER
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
Storage=2
Dock=REF
[InfantryTypes]
1=SLAVE
[SLAVE]
Slaved=yes
Strength=50
Owner=Indigo,Ochre
Speed=6
Sight=5
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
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
Foot=100%
[OverlayTypes]
${overlayNames.map((name,i)=>`${102+i}=${name}`).join("\n")}
${gemNames.map((name,i)=>`${27+i}=${name}`).join("\n")}
${[...overlayNames,...gemNames].map(name=>`[${name}]\nTiberium=yes\nLand=Tiberium`).join("\n")}`));
    graphics.mergeWith(new IniFile(`[REFIMAGE]
Foundation=4x3
DockingOffset0=256,0,0
[MINER]
Voxel=yes
[SLAVE]
${[...overlayNames,...gemNames].map(name=>`[${name}]`).join("\n")}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored harvester no refinery
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${oneOverlayPack(255,mode==="no-ore"?255:gem?27:102)}
[OverlayDataPack]
1=${oneOverlayPack(0,partial?1:mode==="depleted-empty-late"?0:8)}
[Waypoints]
0=25025
1=37037
[Structures]
0=${owned?"Blue":mode==="enemy-no-refinery"?"Amber":"Civilian"},REF,256,25,28,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
${slave?"":"0=Blue,MINER,256,31,26,0,Guard,None,0,0,0,0,0"}
[Infantry]
0=Blue,MECHANIC,256,25,26,1,Guard,0,None,0,0,0,0,0
${slave?"1=Blue,SLAVE,256,31,26,1,Guard,0,None,0,0,0,0,0":""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const miner=local.getOwnedObjects().find(o=>o.name===(slave?"SLAVE":"MINER")) as any;
    const refinery=game.world.getAllObjects().find(o=>o.name==="REF") as any;
    const engineer=local.getOwnedObjects().find(o=>o.name==="MECHANIC") as any;
    const ore=game.world.getAllObjects().find(o=>o.isOverlay()&&(o as any).isTiberium())! as any;
    const oreCount=()=>ore&&game.world.hasObjectId(ore.id)?ore.traits.get(TiberiumTrait).getBailCount():0;
    const read=()=>({tick:game.currentTick,stock:miner.harvesterTrait.getStoredTiberium(),cargo:miner.harvesterTrait.debugGetState(),bails:oreCount(),orePresent:!!ore&&game.world.hasObjectId(ore.id),credit:local.credits,owner:refinery.owner.name,hp:refinery.healthTrait.getHitPoints(),
        ownRefineries:local.getOwnedObjects().filter(o=>o.name==="REF").length,status:miner.harvesterTrait.status,cell:[miner.tile.rx,miner.tile.ry],task:miner.unitOrderTrait.getCurrentTask()?.constructor.name??null,
        docked:refinery.dockTrait.isDocked(miner),reserved:refinery.dockTrait.hasReservedDockForUnit(miner),engineerLive:engineer.isSpawned});
    const transitions:any[]=[];let paid:any=null,prev=read(),capture:any=null,jump:any=null,stopped:any=null,beforeResume:any=null;
    const start=prev;
    game.events.subscribe(EventType.BuildingCapture,(e:any)=>{if(e.target===refinery)capture={tick:game.currentTick,owner:refinery.owner.name};});
    const tick=()=>{
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        const r=read();
        if(!jump&&Math.hypot(r.cell[0]-prev.cell[0],r.cell[1]-prev.cell[1])>1.5)jump={before:prev,after:r};
        if(r.stock!==prev.stock||r.status!==prev.status||r.credit!==prev.credit||r.owner!==prev.owner||r.docked!==prev.docked||r.reserved!==prev.reserved)transitions.push(r);
        if(!paid&&r.credit>start.credit)paid=r;
        prev=r;
    };
    try{
        if(mode==="explicit-late"){tick();tick();actions.orderUnits([miner.id],OrderType.Gather,...orePos);}
        if(mode==="manual-stop-active"){
            while(game.currentTick<30)tick();
            actions.orderUnits([miner.id],OrderType.Stop);while(game.currentTick<60)tick();stopped=read();
        }
        while(game.currentTick<400&&!(owned&&paid))tick();
        const waiting=read();
        if(stop&&mode!=="manual-stop-active"){actions.orderUnits([miner.id],OrderType.Stop);tick();tick();stopped=read();}
        if(recover)actions.orderUnits([engineer.id],OrderType.Capture,refinery.id);
        const limit=recover?1000:1500;
        while(game.currentTick<limit&&!paid&&(!owned||stop))tick();
        if(mode==="manual-stop-resume"){
            beforeResume=read();
            actions.orderUnits([miner.id],OrderType.Gather,...orePos);
            while(game.currentTick<1800&&!paid)tick();
        }
        const end=read();
        return {mode,owned,recover,eligible:canAresHarvestWithoutRefinery(miner),initialType:miner.rules.type,teleporter:miner.rules.teleporter,start,waiting,stopped,beforeResume,capture,paid,end,transitions,jump};
    }finally{turns.dispose();game.dispose();}
}
