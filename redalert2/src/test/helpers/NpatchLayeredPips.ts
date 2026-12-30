import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {Palette} from "@/data/Palette";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {TerrainType} from "@/engine/type/TerrainType";
import {PipOverlay} from "@/engine/renderable/entity/PipOverlay";
import {TextureUtils} from "@/engine/gfx/TextureUtils";
import {SpriteUtils} from "@/engine/gfx/SpriteUtils";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {SelectionModel} from "@/game/gameobject/selection/SelectionModel";
import {OrderType} from "@/game/order/OrderType";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {PipLayerCase} from "./NpatchLayeredPipCases";
import * as THREE from "three";

type Frame={file:string,index:number};
type Draw=(mesh:THREE.Mesh,camera:THREE.OrthographicCamera,centers:THREE.Vector3[])=>number[][];
const tags=(values?:[string?,string?])=>values?.map((v,i)=>v===undefined?"":(i===0?"Pip":"OccupyPip")+"="+v).join("\n")??"";
function syntheticFiles(){
    // Only invented index blocks and colors, not retail pips/pips2 graphics.
    // Assign unique palette indices to all test frames; colors on existing
    // engine-selected frames are explicit fixture data, not native mapping.
    const colors=new Uint8Array(768),files=new Map<string,ShpFile>();
    const rgb:Record<string,[number,number,number]>={"pips2:0":[10,10,10],"pips2:2":[63,63,0],"pips2:3":[0,63,0],
        "pips2:4":[63,0,0],"pips2:5":[0,0,63],"pips:6":[16,16,16],"pips:7":[63,63,63]};
    let index=1;
    for(const file of ["pipbrd","pips","pips2"]){
        const shp=new ShpFile(),w=file==="pipbrd"?26:4,h=file==="pipbrd"?8:4;
        shp.filename=file+".shp";shp.width=w;shp.height=h;
        const n=file==="pipbrd"?2:24;
        for(let i=0;i<n;i++,index++){
            colors.set(rgb[file+":"+i]??[8+(i*7)%45,8+(i*5)%40,8+(i*3)%35],index*3);
            shp.addImage(new ShpImage(new Uint8Array(w*h).fill(index),w,h));
        }
        files.set(file,shp);
    }
    return {files,palette:new Palette(colors)};
}
function createPipViews(game:any,viewer:any,carrier:any,shelter:any,draw?:Draw){
    const {files,palette}=syntheticFiles(),camera=new THREE.OrthographicCamera(-180,180,90,-90,1,5000);
    camera.rotation.order="YXZ";camera.rotation.y=Math.PI/4;camera.rotation.x=-Math.PI/6;camera.updateMatrixWorld();camera.updateProjectionMatrix();
    const find={find:(name:string)=>{const f=files.get(name);if(!f)throw Error("Unexpected test art "+name);return f;}};
    const realCanvas=typeof document!=="undefined",statics=PipOverlay as any;
    const maps=["atlasImageHandles","geometries","buildingHealthGeoCache","unitHealthGeoCache","unitHealthTextures","unitHealthMaterials",
        "controlGroupTextures","controlGroupMaterials","primaryFactoryTextures","primaryFactoryMaterials"];
    const scalars=["atlasCache","material","pipsFile","pips2File","pipBrdFile"];
    const previous=new Map([...maps,...scalars].map(k=>[k,statics[k]]));
    maps.forEach(k=>statics[k]=new Map());scalars.forEach(k=>statics[k]=undefined);
    const original=TextureUtils.textureFromPalette;
    let headless:THREE.DataTexture|undefined;
    if(!realCanvas){
        // Only replace the Canvas-specific palette upload in Bun. The real
        // atlas, frame lookup, sprite geometry, merged meshes and overlay
        // lifecycle run identically. Chromium uses the ordinary Canvas path.
        (TextureUtils as any).textureFromPalette=()=>{
            if(!headless){
                const bytes=new Uint8Array(1024);
                for(let i=0;i<256;i++){const c=palette.getColor(i);bytes.set([c.r,c.g,c.b,255],i*4);}
                headless=new THREE.DataTexture(bytes,256,1);headless.needsUpdate=true;
            }return headless;
        };
    }
    const all:PipOverlay[]=[],disposablePips=new Set<THREE.BufferGeometry>();
    const selections=new Map<PipOverlay,SelectionModel>();
    const overlay=(obj:any)=>{
        const sel=new SelectionModel(obj);sel.setHover(true);
        const view=new PipOverlay(game.rules.general.paradrop,game.rules.audioVisual,obj,{value:viewer},game.alliances,
            sel,find,palette,camera,new Map(),{value:0},{value:false},{value:false},
            (name:string)=>{
                if(name!==game.rules.audioVisual.behind)throw Error("Unexpected animation request "+name);
                // The disabled hidden-object marker is outside the pip test.
                const node=new THREE.Object3D();
                return {setRenderOrder(){},get3DObject:()=>node,create3DObject(){},update(){},dispose(){}};
            },false,false);
        all.push(view);selections.set(view,sel);view.create3DObject();return view;
    };
    const release=()=>{
        for(const v of all)v.dispose();
        for(const geom of disposablePips)geom.dispose();
        for(const k of ["geometries","buildingHealthGeoCache","unitHealthGeoCache"])
            for(const geom of statics[k].values())geom.dispose();
        statics.material?.dispose();PipOverlay.clearCaches();
        for(const [k,v] of previous)statics[k]=v;
        if(!realCanvas){(TextureUtils as any).textureFromPalette=original;headless?.dispose();}
    };
    try{
        const cargo=overlay(carrier),garrison=overlay(shelter);
        const entries=[...files].flatMap(([file,shp])=>Array.from({length:shp.numImages},(_,index)=>{
            const geom=statics.geometries.get(shp.getImage(index));
            return {frame:{file,index},uv:Array.from(geom.getAttribute("uv").array) as number[]};
        }));
        const sample=(view:PipOverlay,tick:number)=>{
            view.update(tick*100);
            const mesh=(view as any).pipsSprite as THREE.Mesh|undefined;
            if(!mesh)return {frames:[] as Frame[],visible:false,pixels:undefined};
            disposablePips.add(mesh.geometry);
            const uv=mesh.geometry.getAttribute("uv").array,pos=mesh.geometry.getAttribute("position"),count=SpriteUtils.VERTICES_PER_SPRITE;
            const frames:Frame[]=[],centers:THREE.Vector3[]=[];
            for(let i=0;i<pos.count;i+=count){
                const u=Array.from(uv.slice(i*2,(i+count)*2));
                const found=entries.filter(e=>e.uv.length===u.length&&e.uv.every((v,j)=>v===u[j]));
                if(found.length!==1)throw Error("Pip geometry does not identify a unique authored frame");
                frames.push(found[0].frame);
                const center=new THREE.Vector3();
                for(let j=i;j<i+count;j++)center.add(new THREE.Vector3(pos.getX(j),pos.getY(j),pos.getZ(j)));
                center.multiplyScalar(1/count);centers.push(center);
            }
            return {frames,visible:mesh.visible,pixels:draw?.(mesh,camera,centers)};
        };
        const visible=(node:THREE.Object3D|undefined)=>{
            if(!node)return false;
            for(let current:THREE.Object3D|null=node;current;current=current.parent)if(!current.visible)return false;
            return true;
        };
        const healthSample=(view:PipOverlay)=>({
            health:visible((view as any).healthBar),box:visible((view as any).selectionBox),
            cargo:visible((view as any).pipsSprite),
        });
        const healthProbe=()=>{
            const views=[cargo,garrison],objects=[carrier,shelter];
            const snapshot=()=>views.map(healthSample);
            const update=()=>{
                const hash=game.getHash();views.forEach(v=>v.update(game.currentTick*100));
                if(game.getHash()!==hash)throw Error("Health bar presentation changed game state");
                return snapshot();
            };
            views.forEach(v=>{selections.get(v)!.setHover(true);selections.get(v)!.setSelected(false);});
            const hovered=update();
            views.forEach(v=>selections.get(v)!.setSelected(true));const selected=update();
            const previous=views.map(v=>(v as any).healthBar);
            // Explicitly authored health change on real HealthTrait objects;
            // this is a rendering invalidation probe, not combat parity.
            objects.forEach(o=>o.healthTrait.setHitPoints(Math.max(1,Math.floor(o.healthTrait.getHitPoints()/2))));
            const damaged=update();const rebuilt=views.map((v,i)=>(v as any).healthBar!==previous[i]);
            views.forEach(v=>{selections.get(v)!.setHover(false);selections.get(v)!.setSelected(false);});
            const deselected=update();
            views.forEach(v=>selections.get(v)!.setHover(true));const rehovered=update();
            return {hovered,selected,damaged,rebuilt,deselected,rehovered,
                typed:objects.map(o=>o.rules.phobosHealthBarHide),hp:objects.map(o=>o.healthTrait.getHitPoints())};
        };
        return {realCanvas,sample(tick:number){return {cargo:sample(cargo,tick),garrison:sample(garrison,tick)};},healthProbe,dispose:release};
    }catch(e){release();throw e;}
}
export function layeredPipBattle(c:PipLayerCase,draw?:Draw,render=true){
    const base=rules.clone(),graphics=art.clone();
    const healthTag=c.phobosHealthProbe?.flag===undefined?"":"HealthBar.Hide="+(c.phobosHealthProbe.flag?"yes":"no");
    base.mergeWith(new IniFile(`[BuildingTypes]
1=SHELTER
[SHELTER]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Sight=8
CanBeOccupied=yes
MaxNumberOccupants=3
${healthTag}
[VAN]
Strength=150
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=8
Passengers=4
SizeLimit=2
OpenTopped=no
${healthTag}
MovementZone=Normal
SpeedType=Track
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=RIDER
2=GUIDE
[RIDER]
Strength=50
Points=10
Cost=100
Speed=6
Sight=4
Size=1
Armor=light
Owner=Indigo,Ochre
Occupier=yes
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
${tags(c.base)}
[GUIDE]
Strength=60
Cost=100
Speed=6
Sight=4
Size=2
Armor=light
Owner=Indigo,Ochre
Occupier=yes
Pip=Yellow
OccupyPip=PersonGreen
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    const mod=new IniFile("[RIDER]\nStrength=65\nPoints=19\n"+tags(c.mod)),
        modeLayer=new IniFile("[RIDER]\nSight=7"),
        later=new IniFile("[RIDER]\nCost=110\n"+tags(c.late));
    graphics.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n"+(c.phobosHealthProbe?"Height=1\n":"")+"[RIDER]\n[GUIDE]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored layered passenger pip retention
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[RIDER]
Speed=7
Strength=90
${tags(c.map)}
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,SHELTER,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,RIDER,256,21,21,1,Guard,0,None,0,0,0,0
1=Blue,GUIDE,256,20,23,1,Guard,0,None,0,0,0,0`);
    // The actual GameFactory, not this test, applies these separate layers.
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Layered Pips,local.ini,standard,yes"),()=>base);
    const participants=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,base,graphics,new IniFile(),mod,[modeLayer,later],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:false,humanPlayers:participants,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.stock?"none":"extended-169",c.phobosHealthProbe?.selected?"0.4.0.2":"none");
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const rider=local.getOwnedObjects().find(o=>o.name==="RIDER")!,guide=local.getOwnedObjects().find(o=>o.name==="GUIDE")!,
        carrier=local.getOwnedObjects().find(o=>o.name==="VAN")!,shelter=local.getOwnedObjects().find(o=>o.name==="SHELTER")!;
    const people=[rider,guide],events:any[]=[],trace:any[]=[],phases:any[]=[];
    const raw=game.rules.getIni().getSection("RIDER")!;
    const effective={rawPip:raw.has("Pip")?raw.getString("Pip"):null,rawOccupyPip:raw.has("OccupyPip")?raw.getString("OccupyPip"):null,
        hasPip:raw.has("Pip"),hasOccupyPip:raw.has("OccupyPip"),typed:rider.rules.pip,
        strength:rider.rules.strength,points:rider.rules.points,rawSpeed:raw.getNumber("Speed"),speed:rider.rules.speed,sight:rider.rules.sight,cost:rider.rules.cost};
    game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===carrier||e.target===shelter)events.push({kind:"enter",tick:game.currentTick,host:e.target.id,person:e.source.id});});
    game.events.subscribe(EventType.EnterTransport,(e:any)=>{if(e.target===carrier)events.push({kind:"transport",tick:game.currentTick,host:e.target.id});});
    game.events.subscribe(EventType.LeaveTransport,(e:any)=>{if(e.target===carrier)events.push({kind:"unload",tick:game.currentTick,host:e.target.id});});
    game.events.subscribe(EventType.BuildingEvacuate,(e:any)=>{if(e.target===shelter)events.push({kind:"evacuate",tick:game.currentTick,host:e.target.id});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(people.includes(e.gameObject))events.push({kind:"spawn",tick:game.currentTick,person:e.gameObject.id});});
    let views:ReturnType<typeof createPipViews>|undefined;
    const read=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),cargo:carrier.transportTrait.units.map((u:any)=>u.id),
        garrison:shelter.garrisonTrait.getOccupantsInEntryOrder().map((u:any)=>u.id),owner:shelter.owner.name,
        people:people.map((u:any)=>({id:u.id,hp:u.healthTrait.getHitPoints(),spawned:u.isSpawned,owner:u.owner.name,at:[u.tile.rx,u.tile.ry],pip:u.rules.pip,
            inTransport:u.limboData?.inTransport===true})),events:events.slice()});
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(read());};
    const until=(p:()=>boolean,msg:string,max=450)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(msg+" "+JSON.stringify(read()));};
    const sample=(label:string)=>{
        const logical=read(),visual=views?.sample(game.currentTick)??null;
        if(game.getHash()!==logical.hash)throw Error("Pip presentation changed game state");
        phases.push({label,logical,visual});
    };
    const board=(u:any)=>{
        actions.orderUnits([u.id],OrderType.EnterTransport,carrier.id);
        until(()=>carrier.transportTrait.units.includes(u),"Actual boarding failed");step();
    };
    const occupy=(u:any)=>{
        actions.orderUnits([u.id],OrderType.Occupy,shelter.id);
        until(()=>shelter.garrisonTrait.getOccupantsInEntryOrder().includes(u),"Actual garrison entry failed");step();
    };
    try{
        if(render)views=createPipViews(game,local,carrier,shelter,draw);
        for(let i=0;i<25;i++)step();sample("empty");
        board(rider);sample("first-cargo");board(guide);sample("both-cargo");
        actions.orderUnits([carrier.id],OrderType.DeploySelected);
        until(()=>carrier.transportTrait.units.length===0&&people.every(u=>u.isSpawned),"Actual unload failed");for(let i=0;i<10;i++)step();sample("unloaded");
        occupy(rider);sample("first-garrison");occupy(guide);sample("both-garrison");
        actions.orderUnits([shelter.id],OrderType.Deploy,shelter.id);
        until(()=>shelter.garrisonTrait.getOccupantCount()===0&&people.every(u=>u.isSpawned),"Actual evacuation failed");for(let i=0;i<10;i++)step();sample("evacuated");
        board(rider);sample("reboarded");
        return {effective,phases,trace,events,healthProbe:c.phobosHealthProbe?views?.healthProbe():undefined,realCanvas:views?.realCanvas??false,ids:{rider:rider.id,guide:guide.id,carrier:carrier.id,shelter:shelter.id}};
    }finally{views?.dispose();turns.dispose();game.dispose();}
}
