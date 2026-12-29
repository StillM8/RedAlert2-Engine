import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { uint8ArrayToBase64String } from "@/util/string";
import { art,rules } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const refineryCases=["stock","art","combined","conflict","facing-only","legacy","invalid","blocked","off-map"] as const;
type Case=typeof refineryCases[number];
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
export function refineryArtSkirmish(mode:Case){
    const combined=mode==="combined";
    const artSettings=mode==="art"||combined?"dockunloadcell=3,0\ndockunloadfacing=4":mode==="conflict"?"DockUnloadCell=3,0\nDockUnloadFacing=0":mode==="facing-only"?"DockUnloadFacing=24":mode==="invalid"?"DockUnloadCell=invalid\nDockUnloadFacing=32":mode==="blocked"?"DockUnloadCell=0,0\nDockUnloadFacing=0":mode==="off-map"?"DockUnloadCell=999,999\nDockUnloadFacing=16":"";
    const legacySettings=mode==="legacy"||mode==="conflict"?"DockUnloadCell=3,2\nDockUnloadFacing=16":"";
    const overlayNames=Array.from({length:26},(_,i)=>`TileOverlay${102+i}`);
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
HarvesterUnit=MINER
HarvesterTooFarDistance=40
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
${legacySettings}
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
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Harvester=yes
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
    graphics.mergeWith(new IniFile(`[REFIMAGE]
Foundation=4x3
DockingOffset0=256,0,0
${artSettings}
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
[Units]
0=Blue,MINER,256,31,26,0,Guard,None,0,0,0,0,0
${combined?"1=Blue,SERVICE,128,31,30,0,Guard,None,0,0,0,0,0":""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const refinery=local.getOwnedObjects().find(o=>o.name==="REF") as any;
    const miner=local.getOwnedObjects().find(o=>o.name==="MINER") as any;
    const tile=(t:any)=>[t.rx,t.ry];
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const read=()=>({tick:game.currentTick,position:tile(miner.tile),facing:miner.direction,stored:miner.harvesterTrait.getStoredTiberium(),
        state:miner.harvesterTrait.status,docked:refinery.dockTrait.isDocked(miner),occupancy:refinery.dockTrait.occupiesDockTile(miner),reserved:refinery.dockTrait.hasReservedDockForUnit(miner),credits:local.credits});
    try{
        if(!miner||!refinery)throw Error("Missing refinery fixture objects");
        const ore=game.world.getAllObjects().find(o=>o.isOverlay()&&(o as any).isTiberium())!;
        if(!ore)throw Error("Authored ore was not mounted");
        const start=read(),raw=tile(ore.tile);
        tick();tick();actions.orderUnits([miner.id],OrderType.Gather,...orePos);
        let maxCargo=0,loaded:any=null,orderSent=false,paid:any=null;
        const unloads:any[]=[];
        for(let i=0;i<600;i++){
            tick();const now=read();maxCargo=Math.max(maxCargo,now.stored);
            if(!orderSent&&now.stored===2){
                loaded=now;orderSent=true;actions.orderUnits([miner.id],OrderType.Dock,refinery.id);
            }
            if(now.state===HarvesterStatus.Unloading)unloads.push(now);
            if(now.credits>start.credits){paid=now;break;}
        }
        const unload=unloads[0]??null;
        const final=read();
        let service:any=null;
        if(combined && paid){
            const van=local.getOwnedObjects().find(o=>o.name==="SERVICE") as any;
            actions.orderUnits([miner.id],OrderType.Stop);tick();
            actions.orderUnits([van.id],OrderType.Dock,refinery.id);
            for(let i=0;i<500&&!refinery.dockTrait.isDocked(van);i++)tick();
            for(let i=0;i<8;i++)tick();
            service={position:tile(van.tile),dock:tile(refinery.dockTrait.getDockTile(0)),docked:refinery.dockTrait.isDocked(van),occupied:refinery.dockTrait.occupiesDockTile(van),harvester:!!van.harvesterTrait};
        }
        return {start,raw,loaded,maxCargo,orderSent,unload,frames:unloads.length,allDocked:unloads.length>0&&unloads.every(s=>s.docked&&s.occupancy),
            sameTile:unloads.length>0&&unloads.every(s=>s.position.join()===unload.position.join()),
            sameFacing:unloads.length>0&&unloads.every(s=>s.facing===unload.facing),paid,final,service,
            authoredCell:refinery.dockTrait.getDockUnloadCell()??null,authoredTarget:refinery.dockTrait.getDockUnloadTile()?tile(refinery.dockTrait.getDockUnloadTile()):null,facing:refinery.dockTrait.getDockUnloadFacing(),dockTile:tile(refinery.dockTrait.getDockTile(0))};
    }finally{turns.dispose();game.dispose();}
}
