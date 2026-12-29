import {Player} from "@/game/Player";
import {Strings} from "@/data/Strings";
import {Palette} from "@/data/Palette";
import {PipOverlay} from "@/engine/renderable/entity/PipOverlay";
import {SelectionLevel} from "@/game/gameobject/selection/SelectionLevel";
import {resolveAresFakeStatusLabel} from "@/extensions/ares/AresFakeBuildingPresentation";
import {OrthographicCamera,Mesh,MeshBasicMaterial} from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {resolveHoverTooltipText} from "@/gui/screen/game/TooltipTextResolver";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export const fakeCases=["ordinary","fake-reveal","fake-hidden"] as const;
export function fakeBuildingSkirmish(mode:typeof fakeCases[number]){
        const fake=mode!=="ordinary",reveal=mode!=="fake-hidden";
        const cfg=rules.clone(),graphics=art.clone();
        cfg.mergeWith(new IniFile(`[BuildingTypes]
1=DECOY
[DECOY]
Factory=InfantryType
Strength=300
Cost=200
UIName=NAME:REAL
EnemyUIName=NAME:COVER
Fake=${fake?"yes":"no"}
Selectable=yes
Owner=Indigo,Ochre
Sight=1
Spyable=yes
SpyEffect.Custom=yes
SpyEffect.RevealProduction=${reveal?"yes":"no"}
[InfantryTypes]
1=VISITOR
[VISITOR]
Owner=Indigo,Ochre
Strength=100
Cost=120
Speed=6
Sight=3
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Agent=yes
Infiltrate=yes
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
        graphics.mergeWith(new IniFile("[DECOY]\nFoundation=1x1\n[VISITOR]"));
        const map=new MapFile().fromString(`[Basic]
Name=Authored visible decoy research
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
2=28027
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DECOY,256,26,24,0,None,0,0,1,Guard,0,0,0,0,0
3=Azure,DEPOT,256,28,27,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,VISITOR,256,20,20,1,Guard,0,None,0,0,0,0,0`);
        const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,true);
        const obj=game.world.getAllObjects().find(o=>o.name==="DECOY")!,visitor=local.getOwnedObjects(true).find(o=>o.name==="VISITOR")!;
        const owner=obj.owner,ally=game.getPlayerByName("Azure"),observer=new Player("Observer");
        if(game.alliances.areAllied(local,ally))game.alliances.breakAlliance(local,ally);game.alliances.forceAlliance(owner,ally);
        const strings=new Strings({"NAME:REAL":"Real facility","NAME:COVER":"Covered facility","TXT_FAKE":"Localized fake","TXT_PRIMARY":"Production leader"});
        const view={value:owner};
        const selection=game.getUnitSelection().getOrCreateSelectionModel(obj);
        const fullOverlay=typeof document!=="undefined";
        let overlay:PipOverlay|undefined;
        if(fullOverlay){
            const frames=Array.from({length:24},(_,i)=>({width:4,height:4,x:0,y:0,imageData:new Uint8Array(16).fill(i+1)}));
            const file={width:4,height:4,numImages:24,getImage:(i:number)=>frames[i]};
            const finder={find:(name:string)=>{if(!["pipbrd","pips","pips2"].includes(name))throw Error("Unexpected pip art "+name);return file;},tryFind:()=>undefined};
            const palette=new Palette(new Uint8Array(768).fill(32));
            const camera=new OrthographicCamera(-30,30,30,-30,.01,1000);camera.position.z=50;camera.updateMatrixWorld();
            overlay=new PipOverlay(game.rules.general.paradrop,game.rules.audioVisual,obj,view,game.alliances,selection,
                finder,palette,camera,strings as any,{value:0},{value:false},{value:false},()=>{throw Error("Unexpected anim")},false,false);
            overlay.create3DObject();
        }
        const sample=(viewer:any,level=SelectionLevel.Selected)=>{
            const hover={entity:{gameObject:obj,getUiName:()=>obj.getUiName()}};
            const before=game.getHash(),label=resolveAresFakeStatusLabel(obj,viewer,game.alliances)??null;
            let sprite:any=null,canvasHash:string|null=null;
            if(overlay){
                view.value=viewer;selection.setSelectionLevel(level);overlay.update(100);
                const mesh=(overlay as any).primaryFactorySprite as Mesh|undefined;
                sprite=!!mesh?.visible&&mesh?.parent===overlay.get3DObject();
                if(sprite){
                    const canvas=((mesh!.material as MeshBasicMaterial).map!.image as HTMLCanvasElement);
                    const rgba=canvas.getContext("2d")!.getImageData(0,0,canvas.width,canvas.height).data;
                    let hash=2166136261;for(const v of rgba)hash=Math.imul(hash^v,16777619);
                    canvasHash=canvas.width+"x"+canvas.height+":"+(hash>>>0);
                }
            }
            return {name:resolveHoverTooltipText(hover,strings,false,viewer,game.alliances)??null,label,sprite,canvasHash,presentationOnly:game.getHash()===before};
        };
        const labels=()=>({owner:sample(owner),ally:sample(ally),observer:sample(observer),enemy:sample(local),enemyHover:sample(local,SelectionLevel.Hover),ownerAgain:sample(owner)});
        const read=()=>({tick:game.currentTick,spawned:obj.isSpawned,disposed:obj.isDisposed,destroyed:obj.isDestroyed,
            present:game.world.hasObjectId(obj.id),owned:obj.owner.getOwnedObjects(true).includes(obj),labels:labels(),
            reveal:local.production.hasRevealedFactory(obj.id),hp:obj.healthTrait.getHitPoints(),
            primary:obj.owner.production.getPrimaryFactory(obj.rules.factory)===obj});
        const discovered:any[]=[],infiltration:any[]=[];
        game.events.subscribe(EventType.ObjectDiscovered,(e:any)=>{if(e.target===obj)discovered.push({tick:game.currentTick,player:e.player.name});});
        game.events.subscribe(EventType.BuildingInfiltration,(e:any)=>{if(e.target===obj)infiltration.push(game.currentTick);});
        const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        let initial:any=null,afterDiscovery:any=null,afterSpy:any=null,alliance:any=null;
        try{
            for(let i=0;i<15;i++)tick();initial=read();
            actions.orderUnits([visitor.id],OrderType.Move,25,24);
            for(let i=0;i<180&&discovered.length===0;i++)tick();
            afterDiscovery=read();
            if(!obj.isDisposed&&obj.isSpawned){
                actions.orderUnits([visitor.id],OrderType.Occupy,obj.id);
                for(let i=0;i<350&&infiltration.length===0;i++)tick();
                afterSpy=read();
            }
            game.alliances.breakAlliance(owner,ally);const hostile=sample(ally);
            game.alliances.forceAlliance(owner,ally);alliance={hostile,restored:sample(ally)};
            return {mode,fake,reveal,initial,afterDiscovery,afterSpy,discovered,infiltration,alliance,fullOverlay};
        }finally{overlay?.dispose();turns.dispose();game.dispose();}
}
