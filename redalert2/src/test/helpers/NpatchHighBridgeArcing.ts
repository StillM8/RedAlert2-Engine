import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {HighBridgeHeadType} from "@/game/theater/TileSets";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {LosHelper} from "@/game/gameobject/unit/LosHelper";
import {DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {WorldInteraction} from "@/gui/screen/game/worldInteraction/WorldInteraction";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {BoxedVar} from "@/util/BoxedVar";
import {uint8ArrayToBase64String} from "@/util/string";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
/** Independently authored packed map bridge pieces (not an injected bridge
 * object). Real MapFile/Bridges/TileOccupation create the span. */
function bridgeOverlayPack(){
    const indices=Array.from({length:5},(_,i)=>25+i+512*25);
    const bytes:number[]=[];
    for(let i=0;i<32;i++){
        const packet:number[]=[],fill=(n:number)=>{if(n)packet.push(0xfe,n&255,n>>8,255);};
        let cursor=0;
        for(const index of indices){
            const local=index-i*8192;if(local<0||local>=8192)continue;
            fill(local-cursor);packet.push(0x81,24);cursor=local+1;
        }
        fill(8192-cursor);packet.push(0x80);bytes.push(packet.length&255,packet.length>>8,0,32,...packet);
    }
    return uint8ArrayToBase64String(Uint8Array.from(bytes));
}
export type BridgeTargetKind="bridge"|"ground";
export type BridgeRoute="ui"|"wire"|"idle";
export function runHighBridgeArcing(stock=false,cliff=true,subjectToCliffs=false,kind:BridgeTargetKind="bridge",force=false,route:BridgeRoute="ui"){
    const cfg=rules.clone().mergeWith(new IniFile(`[AudioVisual]
Gravity=6
[CombatDamage]
BridgeStrength=1000
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
TechLevel=-1
Sight=20
[VehicleTypes]
1=PROBER
2=DECKMARK
3=FLOATMARK
4=GROUNDMARK
[PROBER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Primary=GAMEARC
Speed=6
Sight=18
ROT=15
Turret=yes
Selectable=yes
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
NavalTargeting=5
LandTargeting=0
CanPassiveAquire=no
CanRetaliate=no
[DECKMARK]
Strength=500
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Speed=6
Sight=6
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[FLOATMARK]
Strength=500
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Speed=6
Sight=6
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[GROUNDMARK]
Strength=500
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Speed=6
Sight=6
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[GAMEARC]
Damage=10
ROF=30
Range=12
Speed=100
FireOnce=yes
Projectile=ARCMARK
Warhead=DAMAGE
[ARCMARK]
Arcing=yes
SubjectToCliffs=${subjectToCliffs?"yes":"no"}
SubjectToWalls=no
AG=yes
AA=no
Inaccurate=no
FlakScatter=no
[Clear]
Track=100%
Float=0%
[Road]
Track=100%
Float=0%
[Water]
Track=0%
Foot=0%
Float=100%
[TileOverlay24]
Land=Road
[TileOverlay100]
Land=Clear
`));
    const graphics=art.clone().mergeWith(new IniFile("[PROBER]\nVoxel=yes\n[DECKMARK]\nVoxel=yes\n[FLOATMARK]\nVoxel=yes\n[GROUNDMARK]\nVoxel=yes\n[TileOverlay24]\n[TileOverlay100]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored high bridge targeting
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${bridgeOverlayPack()}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=34034
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,34,30,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,PROBER,256,20,25,64,Guard,None,0,0,0,0,0,0
1=Amber,DECKMARK,256,27,25,64,Guard,None,0,0,1,0,0,0
2=Amber,FLOATMARK,256,27,25,64,Guard,None,0,0,0,0,0,0
3=Amber,GROUNDMARK,256,20,22,64,Guard,None,0,0,0,0,0,0
`);
    // Author the synthetic tile metadata before GameFactory; no running
    // map changes, injected bridge pieces, or fake occupancy/elevation.
    for(const tile of map.tiles)if(tile){
        const x=tile.rx,y=tile.ry;
        if(x>=25&&x<=29&&y>=24&&y<=26)tile.tileNum=1;
        if((x===24||x===30)&&y>=24&&y<=26){tile.tileNum=x===24?2:3;tile.z=4;}
        if(cliff&&x===22&&y===25){tile.tileNum=4;tile.z=4;}
    }
    map.maxTileNum=4;
    const terrain={
        getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:n===2||n===3?TerrainType.Pavement:n===4?TerrainType.Cliff:TerrainType.Clear,
            rampType:0,height:n===4?4:0}),
        isCliffTile:(n:number)=>n===4,
        isHighBridgeBoundaryTile:(n:number)=>n===2||n===3,
        isHighBridgeMiddleTile:()=>false,
        getTile:(n:number)=>({index:n}),
        getSetNum:(n:number)=>n===2||n===3?1:0,
        getGeneralValue:(key:string)=>key==="WoodBridgeSet"?2:1,
        getHighBridgeHeadType:(index:number)=>index===2?HighBridgeHeadType.TopLeft:index===3?HighBridgeHeadType.BottomRight:undefined,
        getOppositeHighBridgeHeadType:(type:HighBridgeHeadType)=>type===HighBridgeHeadType.TopLeft?HighBridgeHeadType.BottomRight:HighBridgeHeadType.TopLeft,
    };
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,High bridge fixture,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
            humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue"),enemy=game.getPlayerByName("Amber");
    game.init(local);game.start();
    const actor=local.getOwnedObjects().find(o=>o.name==="PROBER")!,deck=enemy.getOwnedObjects().find(o=>o.name==="DECKMARK")!,
        floating=enemy.getOwnedObjects().find(o=>o.name==="FLOATMARK")!,ground=enemy.getOwnedObjects().find(o=>o.name==="GROUNDMARK")!;
    const target=kind==="bridge"?deck:ground,bridge=game.map.tileOccupation.getBridgeOnTile(deck.tile);
    if(!bridge?.isHighBridge()||!deck.onBridge||floating.onBridge)throw Error("Missing real bridge occupancy");
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const records:any[]=[];
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(tick,actions){
        records.push(...actions.map(a=>({tick,who:a.player.name,type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())})));
    }});turns.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    const shots:any[]=[],projectiles:any[]=[],impacts:any[]=[],hits:any[]=[],projectileEnds:any[]=[];
    const point=(o:any)=>[o.tile.rx,o.tile.ry];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots.push({tick:game.currentTick,source:actor.id,
        target:actor.attackTrait.captureState().currentTargetId,weapon:e.weapon.rules.name});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const obj=e.gameObject;
        if(obj.isProjectile?.()&&obj.fromObject===actor)projectiles.push({tick:game.currentTick,id:obj.id,target:obj.target.obj?.id??null,
            arcing:obj.rules.arcing,cliffs:obj.rules.subjectToCliffs,source:actor.id});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{const p=e.target;if(p?.isProjectile?.()&&p.fromObject===actor)
        projectileEnds.push({tick:game.currentTick,id:p.id,at:point(p),elevation:p.tileElevation,collision:p.collisionType});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===actor)impacts.push({tick:game.currentTick,at:[e.centerTile.rx,e.centerTile.ry],
        elevation:e.elevation,zone:e.zone,position:[e.position.x,e.position.y,e.position.z]});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.attacker?.obj===actor)hits.push({tick:game.currentTick,id:e.target.id,damage:e.damageHitPoints});});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),sourceAt:point(actor),sourceLand:actor.tile.landType,
        sourceHp:actor.healthTrait.getHitPoints(),targetHp:target.healthTrait.getHitPoints(),deckHp:deck.healthTrait.getHitPoints(),
        floatingHp:floating.healthTrait.getHitPoints(),groundHp:ground.healthTrait.getHitPoints(),bridgeHp:bridge.healthTrait.getHitPoints(),
        task:actor.unitOrderTrait.getCurrentTask()?.constructor.name??null,tasks:actor.unitOrderTrait.captureState(),
        target:actor.attackTrait.captureState().currentTargetId,weapon:actor.primaryWeapon.captureState(),
        activeProjectiles:game.world.getAllObjects().filter(o=>o.isProjectile()&&o.fromObject===actor).map(o=>({id:o.id,at:point(o),elevation:o.tileElevation}))});
    const trace:ReturnType<typeof read>[]=[];
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(read());};
    try{
        for(let i=0;i<35;i++)step();
        const selector=new UnitSelectionHandler(undefined,undefined,local,game.getUnitSelection(),undefined,2,game.rules.npatchEdition,game);
        selector.selectSingleUnit(actor);
        const handler=DefaultActionHandler.factory({createTransientAnim(){}},game.getUnitSelection(),selector,local,game.map,game,game.rules.audioVisual);
        const emitted:any[]=[];
        handler.onOrder.subscribe(({orderType,target,terminal})=>{
            emitted.push({type:orderType,target:target.obj?.id??null,at:[target.tile.rx,target.tile.ry],terminal});
            if(target.obj)api.orderUnits([actor.id],orderType,target.obj.id);
            else api.orderUnits([actor.id],orderType,target.tile.rx,target.tile.ry);
        });
        const before=read(),spec=bridge.bridgeTrait.bridgeSpec,cliffTile=game.map.tiles.getByMapCoords(22,25);
        const geom={id:bridge.id,name:bridge.name,high:bridge.isHighBridge(),x:bridge.isXBridge(),elevation:bridge.tileElevation,
            deckAt:point(deck),deckOn:deck.onBridge,deckElevation:deck.tileElevation,deckZone:deck.zone,
            deckLand:deck.tile.landType,aboveLand:deck.tile.onBridgeLandType,deckOccupants:game.map.getGroundObjectsOnTile(deck.tile).map((o:any)=>o.id),
            deckPlaceholders:game.map.getGroundObjectsOnTile(deck.tile).filter((o:any)=>o.isOverlay()&&o.isBridgePlaceholder()).map((o:any)=>o.id),
            deckVehicle:deck.isVehicle(),floatVehicle:floating.isVehicle(),sourceVehicle:actor.isVehicle(),targetOwner:target.owner.name,sourceOwner:actor.owner.name,
            floatAt:point(floating),floatOn:floating.onBridge,floatElevation:floating.tileElevation,floatZone:floating.zone,
            spec:spec?{start:[spec.start.rx,spec.start.ry,spec.start.z],end:[spec.end.rx,spec.end.ry,spec.end.z],high:spec.isHigh}:null,
            pieces:game.world.getAllObjects().filter(o=>o.isOverlay()&&o.isHighBridge()).sort((a,b)=>a.tile.rx-b.tile.rx).map(o=>{
                const p=game.map.bridges.getPieceAtTile(o.tile)!;
                return {id:o.id,at:point(o),elevation:o.tileElevation,prev:p.prev?.obj.id??null,next:p.next?.obj.id??null,head:p.headType,span:o.bridgeTrait.bridgeSpec===spec};
            }),
            cliff:{at:[cliffTile.rx,cliffTile.ry],z:cliffTile.z,terrain:cliffTile.terrainType,land:cliffTile.landType},
            targetBridge:game.createTarget(target,target.tile).getBridge()?.id??null,
            targetZone:target.zone,targetElevation:target.tileElevation,sourceZone:actor.zone,
            arcing:actor.primaryWeapon.projectileRules.arcing,subjectToCliffs:actor.primaryWeapon.projectileRules.subjectToCliffs};
        const direct=new AttackOrder(game,{forceAttack:force}).set(actor,game.createTarget(target,target.tile));
        const valid=direct.isValid()&&direct.isAllowed(),los=new LosHelper(game.map.tiles,game.map.tileOccupation).hasLineOfSight(actor,target,actor.primaryWeapon),
            shrouded=game.mapShroudTrait.getPlayerShroud(local).isShrouded(target.tile,target.tileElevation);
        const hover={tile:target.tile,gameObject:target},mods={ctrlKey:force};
        handler.update(hover,selector.getSelectedUnits(),false,mods,false);
        const pointer=handler.getPointerType(false);
        if(route==="ui"){
            const interaction=Object.assign(Object.create(WorldInteraction.prototype),{defaultActionHandler:handler,unitSelectionHandler:selector});
            interaction.handleDefaultClickAction(false,true,false,false,mods,hover);
        }else if(route==="wire")api.orderUnits([actor.id],force?OrderType.ForceAttack:OrderType.Attack,target.id);
        const wire=queue.peekAll().map(a=>({type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())}));
        if(route==="wire")for(const out of queue.dequeueAll()){const input=factory.create((out as any).actionType);input.unserialize(out.serialize());queue.push(input);}
        // Only post-order trace: all fresh route variants have same actual
        // pre-order world and identical local selection for hash comparison.
        trace.length=0;
        for(let i=0;i<150;i++)step();
        return {stock,cliff,subjectToCliffs,kind,force,route,ids:{actor:actor.id,deck:deck.id,floating:floating.id,ground:ground.id,target:target.id},
            geom,valid,los,shrouded,selected:selector.getSelectedUnits().map(o=>o.id),pointer,emitted,wire,records,before,
            shots,projectiles,projectileEnds,impacts,hits,trace,after:read()};
    }finally{turns.dispose();game.dispose();}
}
