import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {Palette} from "@/data/Palette";
import {FactoryType} from "@/game/rules/TechnoRules";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {CombatantSidebarModel} from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import {SidebarCard} from "@/gui/screen/game/component/hud/SidebarCard";
import {UiObjectSprite} from "@/gui/UiObjectSprite";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

const names=["RANKEDVAN","PLAINVAN","FROZENVAN","RANKEDINF","PLAININF","FROZENINF"] as const;
export function runPrepromotedCameo(stock=false,spyBonus=false){
    const makeType=(name:string,infantry:boolean)=>`[${name}]
Strength=100
Cost=75
TechLevel=1
Prerequisite=${infantry?"BARRACK":"GARAGE"}
Owner=Indigo,Ochre
Speed=6
Sight=10
ROT=12
Trainable=${name.startsWith("FROZEN")?"no":"yes"}
MovementZone=${infantry?"Infantry":"Normal"}
SpeedType=${infantry?"Foot":"Track"}
Locomotor=${infantry?"{4A582744-9839-11d1-B709-00A024DDAFD1}":"{4A582741-9839-11d1-B709-00A024DDAFD1}"}
CanPassiveAquire=no
CanRetaliate=no`;
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.15
MaximumQueuedObjects=5
VeteranRatio=1
VeteranCap=2
[Indigo]
VeteranUnits=RANKEDVAN,FROZENVAN
VeteranInfantry=RANKEDINF,FROZENINF
[BuildingTypes]
1=GARAGE
2=BARRACK
3=ENEMYSHOP
[ENEMYSHOP]
Factory=UnitType
WeaponsFactory=yes
Spyable=yes
Strength=300
Owner=Indigo,Ochre
Sight=10
Power=0
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
TechLevel=-1
Sight=15
Power=100
[GARAGE]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Cost=200
Owner=Indigo,Ochre
Power=20
Sight=10
[BARRACK]
Factory=InfantryType
Strength=300
Cost=200
Owner=Indigo,Ochre
Power=20
Sight=10
[VehicleTypes]
1=RANKEDVAN
2=PLAINVAN
3=FROZENVAN
[InfantryTypes]
1=RANKEDINF
2=PLAININF
3=FROZENINF
4=OPERATIVE
[OPERATIVE]
Owner=Indigo,Ochre
Strength=100
Cost=120
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Agent=yes
Infiltrate=yes
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
${names.map((name,i)=>makeType(name,i>=3)).join("\n")}
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile(`[GARAGE]\nFoundation=3x2\n[BARRACK]\nFoundation=2x2
[ENEMYSHOP]
Foundation=1x1
[OPERATIVE]
${names.map((name,i)=>`[${name}]\n${i<3?"Voxel=yes\n":""}Cameo=${name}BASE\nAltCameo=${name}ALT`).join("\n")}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored prepromoted cameo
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
1=30026
[Structures]
0=Blue,DEPOT,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,GARAGE,256,23,19,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,BARRACK,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
${spyBonus?"4=Amber,ENEMYSHOP,256,29,24,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]\n0=Blue,OPERATIVE,256,28,24,1,Guard,0,None,0,0,0,0,0":""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,stock?"none":"extended-169",graphics);
    const model=new CombatantSidebarModel(local,game),shp=new ShpFile(),palette=new Palette(new Uint8Array(768).map((_,i)=>(i*7)%64));
    shp.width=60;shp.height=48;shp.filename="authored-cameo-frames.shp";
    const frameNames=names.flatMap(n=>[n.toLowerCase()+"base.shp",n.toLowerCase()+"alt.shp"]);
    for(let i=0;i<frameNames.length;i++)shp.images.push(new ShpImage(new Uint8Array(60*48).fill(i+1),60,48));
    shp.numImages=shp.images.length;
    const frameMap=new Map(frameNames.map((name,i)=>[name,i]));
    const card=Object.create(SidebarCard.prototype) as SidebarCard;
    (card as any).props={cameoNameToIdMap:frameMap,cameoPalettes:new Map([["cameo.pal",palette]]),cameoPalette:palette};
    const sprite=UiObjectSprite.fromShpFile(shp,palette,new THREE.OrthographicCamera(-60,60,48,-48,.01,100),false);
    const browser=typeof document!=="undefined";
    if(browser)sprite.create3DObject();
    const namesRead=()=>{
        const before=game.getHash();model.updateAvailableObjects(game.art);
        const values=names.map((name,i)=>{
            const item=model.tabs.flatMap(t=>t.items).find(it=>it.target.rules.name===name);
            if(!item)throw Error("Actual available item missing "+name);
            card.updateCameo(item,sprite);
            const frame=sprite.getFrame(),expected=2*i;
            return {name,cameo:item.cameo,alternate:frame===expected+1,frame,pixel:shp.getImage(frame).imageData[0],
                builtMesh:browser&&!!sprite.get3DObject(),visible:sprite.isVisible(),disabled:item.disabled};
        });
        if(game.getHash()!==before)throw Error("Sidebar presentation changed simulation");
        return values;
    };
    const produced:{name:string;rank:number;value:number;id:number}[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===local&&names.includes(e.target.name))
        produced.push({name:e.target.name,rank:e.target.veteranLevel,value:e.target.purchaseValue,id:e.target.id});});
    const step=(n=1)=>{while(n-->0)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const wait=(p:()=>boolean,max=1800)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Paid production timeout "+JSON.stringify(produced));};
    const unit=(name:string)=>local.getOwnedObjects().find(o=>o.name===name);
    try{
        step(45);const initial=namesRead();
        let infiltrated:any=null;
        if(spyBonus){
            const spy=unit("OPERATIVE")!,enemyShop=game.world.getAllObjects().find(o=>o.name==="ENEMYSHOP")!;
            game.events.subscribe(EventType.BuildingInfiltration,(e:any)=>{if(e.source===spy&&e.target===enemyShop)infiltrated=namesRead();});
            actions.orderUnits([spy.id],OrderType.Occupy,enemyShop.id);
            wait(()=>!spy.isSpawned&&local.production.hasVeteranType(FactoryType.UnitType));
            if(!infiltrated)throw Error("Actual land factory infiltration notice absent");
        }
        const beforeCredit=local.credits,updates:any[]=[];
        for(const [i,name] of names.entries()){
            const type=i<3?ObjectType.Vehicle:ObjectType.Infantry,queue=i<3?QueueType.Vehicles:QueueType.Infantry;
            actions.queueForProduction(queue,type,name,1);
            wait(()=>!!unit(name)&&!unit("GARAGE")!.factoryTrait.deliveringUnit);
            const target=unit(name)!;
            if(i<3){actions.orderUnits([target.id],OrderType.Move,27,21+i);wait(()=>target.tile.rx===27&&target.tile.ry===21+i);}
            else{actions.orderUnits([target.id],OrderType.Move,24+i-3,25);wait(()=>target.tile.rx===24+i-3&&target.tile.ry===25);}
            step(5);updates.push(namesRead());
        }
        const ranks=names.map(n=>unit(n)!.veteranLevel),paid=beforeCredit-local.credits;
        return {stock,spyBonus,initial,infiltrated,updates,ranks,paid,produced,final:updates.at(-1),hash:game.getHash(),browser};
    }finally{sprite.destroy();turns.dispose();game.dispose();}
}
