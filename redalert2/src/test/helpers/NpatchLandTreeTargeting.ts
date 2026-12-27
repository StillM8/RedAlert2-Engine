import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionType} from "@/game/action/ActionType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {WorldInteraction} from "@/gui/screen/game/worldInteraction/WorldInteraction";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type TreeTargetKind="land-tree"|"shore-tree"|"land-cell"|"shore-cell"|"water-unit"|"water-cell";
export type TreeActorKind="submerged"|"organic";
export type TreeTargetRoute="ui"|"wire"|"move-wire"|"idle";
export function runLandTreeTargeting(stock=false,landMode:0|1=1,actorKind:TreeActorKind="submerged",kind:TreeTargetKind="land-tree",force=true,route:TreeTargetRoute="ui"){
    const cfg=rules.clone().mergeWith(new IniFile(`[VehicleTypes]
1=TESTER
2=FLOATMARK
[TerrainTypes]
0=LANDGROVE
1=SHOREGROVE
[LANDGROVE]
Strength=500
LegalTarget=yes
Immune=no
SnowOccupationBits=7
[SHOREGROVE]
Strength=500
LegalTarget=yes
Immune=no
SnowOccupationBits=7
[TESTER]
Strength=300
Owner=Indigo,Ochre
Speed=6
ROT=12
Sight=15
Primary=GAMEPROBE
Naval=yes
Underwater=${actorKind==="submerged"?"yes":"no"}
Organic=${actorKind==="organic"?"yes":"no"}
NavalTargeting=5
LandTargeting=${landMode}
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[FLOATMARK]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Speed=6
Sight=5
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[GAMEPROBE]
Damage=10
ROF=20
Range=8
Speed=100
FireOnce=yes
Projectile=GAMEMARK
Warhead=DAMAGE
[GAMEMARK]
Inviso=yes
AG=yes
AA=no
[DAMAGE]
Wood=yes
Wall=yes
[Beach]
Track=100%
Foot=100%
Float=0%
[Clear]
Track=100%
Foot=100%
Float=0%
[Water]
Track=0%
Foot=0%
Float=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[TESTER]\nVoxel=yes\n[FLOATMARK]\nVoxel=yes\n[LANDGROVE]\n[SHOREGROVE]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored land-tree targeting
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
1=26030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,TESTER,256,22,25,0,Guard,None,0,0,0,0,0,0
1=Amber,FLOATMARK,256,24,27,0,Guard,None,0,0,0,0,0,0
[Terrain]
22024=LANDGROVE
23026=SHOREGROVE
`);
    for(const tile of map.tiles)if(tile&&tile.ry>=24)tile.tileNum=1;else if(tile&&tile.ry===23)tile.tileNum=2;
    map.maxTileNum=2;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:n===2?TerrainType.Shore:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored water cells,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
            humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue"),enemy=game.getPlayerByName("Amber");
    game.init(local);game.start();
    const actor=local.getOwnedObjects().find(o=>o.name==="TESTER")!,ship=enemy.getOwnedObjects().find(o=>o.name==="FLOATMARK")!,
        land=game.world.getAllObjects().find(o=>o.name==="LANDGROVE")!,shore=game.world.getAllObjects().find(o=>o.name==="SHOREGROVE")!;
    const actionFactory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(actionFactory,game,local.name);
    const recorded:{tick:number;type:number;print:string}[]=[];
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(tick,actions){
        recorded.push(...actions.map(a=>({tick,type:(a as any).actionType,print:a.print()})));
    }});turns.init();
    const actions=new ActionsApi(game as any,actionFactory,queue,local);
    const shots:{tick:number;weapon:string;targetId:number|null;at:number[]|null}[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===actor){
            const target=actor.attackTrait.currentTarget;
            shots.push({tick:game.currentTick,weapon:e.weapon.rules.name,targetId:target?.obj?.id??null,
                at:target?.tile?[target.tile.rx,target.tile.ry]:null});
        }
    });
    const step=(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const targetObj=kind==="water-unit"?ship:kind==="land-tree"?land:kind==="shore-tree"?shore:undefined;
    const tile=kind==="water-cell"?game.map.tiles.getByMapCoords(24,26):
        kind==="land-cell"?land.tile:kind==="shore-cell"?shore.tile:targetObj!.tile;
    const orderType=force?OrderType.ForceAttack:OrderType.Attack;
    const submittedType=route==="move-wire"?OrderType.Move:orderType;
    const read=()=>({tick:game.currentTick,actorAt:[actor.tile.rx,actor.tile.ry],actorHp:actor.healthTrait.getHitPoints(),actorLandType:actor.tile.landType,
        shipHp:ship.healthTrait.getHitPoints(),landHp:land.healthTrait.getHitPoints(),shoreHp:shore.healthTrait.getHitPoints(),
        actorSubmerged:actor.submergibleTrait?.isSubmerged()??false,actorOrganic:actor.rules.organic,
        tasks:actor.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),hash:game.getHash()});
    try{
        step(35);
        const model=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,model,undefined,2,game.rules.npatchEdition,game);
        selector.selectSingleUnit(actor);
        const handler=DefaultActionHandler.factory({createTransientAnim(){}},model,selector,local,game.map,game,game.rules.audioVisual);
        const emitted:{type:number;at:number[];targetId:number|null;terminal:boolean}[]=[];
        handler.onOrder.subscribe(({orderType,target,terminal})=>{
            emitted.push({type:orderType,at:[target.tile.rx,target.tile.ry],targetId:target.obj?.id??null,terminal});
            if(target.obj)actions.orderUnits([actor.id],orderType,target.obj.id);
            else actions.orderUnits([actor.id],orderType,target.tile.rx,target.tile.ry);
        });
        const hover={tile,gameObject:targetObj},mods={ctrlKey:force};
        const shroud=game.mapShroudTrait.getPlayerShroud(local);
        const actualCell={at:[tile.rx,tile.ry],terrain:tile.terrainType,landType:tile.landType,
            occupants:game.map.getGroundObjectsOnTile(tile).map((o:any)=>o.id),shrouded:shroud.isShrouded(tile,targetObj?.tileElevation)};
        const before=read();
        const authored={vehicle:actor.isVehicle(),naval:actor.rules.naval,underwater:actor.rules.underwater,
            organic:actor.rules.organic,locomotor:actor.rules.locomotor,treeTypes:[land.isTerrain(),shore.isTerrain()],
            treeSpawned:[land.isSpawned,shore.isSpawned],treeLegal:[land.rules.legalTarget,shore.rules.legalTarget]};
        const directAttack=new AttackOrder(game,{forceAttack:force}).set(actor,game.createTarget(targetObj,tile));
        const attackAdmitted=directAttack.isValid()&&directAttack.isAllowed();
        if(game.getHash()!==before.hash)throw Error("Attack admission query changed world");
        let pointer:number|null=null,wire:any[]=[];
        if(route==="ui"){
            handler.update(hover,selector.getSelectedUnits(),false,mods,false);
            pointer=handler.getPointerType(false);
            // Real battlefield click dispatcher on the actual hover/selected
            // objects; renderer and input-event source alone are adapters.
            const interaction=Object.assign(Object.create(WorldInteraction.prototype),{defaultActionHandler:handler,unitSelectionHandler:selector});
            interaction.handleDefaultClickAction(false,true,false,false,mods,hover);
        }
        if(route==="wire"||route==="move-wire"){
            if(targetObj)actions.orderUnits([actor.id],submittedType,targetObj.id);
            else actions.orderUnits([actor.id],submittedType,tile.rx,tile.ry);
            const outgoing=queue.dequeueAll();
            wire=outgoing.map(a=>({type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())}));
            for(const out of outgoing){
                const incoming=actionFactory.create((out as any).actionType);
                incoming.unserialize(out.serialize());queue.push(incoming);
            }
        }
        const queued=queue.peekAll().map(a=>({type:(a as any).actionType,print:a.print()}));
        const hashes:number[]=[],tasks:string[][]=[];
        for(let i=0;i<65;i++){step();const state=read();hashes.push(state.hash);tasks.push(state.tasks);}
        const after=read();
        return {stock,landMode,actorKind,kind,route,force,authored,orderType,submittedType,attackAdmitted,pointer,emitted,wire,queued,
            recorded:recorded.filter(a=>a.tick>=before.tick&&a.type===ActionType.OrderUnits),before,after,shots,hashes,tasks,
            ids:{actor:actor.id,ship:ship.id,land:land.id,shore:shore.id,target:targetObj?.id??null},actualCell,selected:selector.getSelectedUnits().map(o=>o.id),
            actorMode:actor.rules.landTargeting,actorZone:actor.zone,shipZone:ship.zone};
    }finally{turns.dispose();game.dispose();}
}
