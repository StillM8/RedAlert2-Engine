import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {SuperWeaponStatus} from "@/game/SuperWeapon";
import {SuperWeaponType} from "@/game/type/SuperWeaponType";
import {SuperWeaponsTrait} from "@/game/trait/SuperWeaponsTrait";
import {ObjectType} from "@/engine/type/ObjectType";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {DominatorScoreCase} from "./NpatchDominatorScoreCases";
export {dominatorScoreCases} from "./NpatchDominatorScoreCases";

export function dominatorScoreBattle(c:DominatorScoreCase){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
DominatorCaptureRange=1
DominatorDamage=${c.nonlethal?20:250}
DominatorWarhead=DOMWH
DominatorFirstAnim=SYNTHCLOUD
DominatorSecondAnim=SYNTHPULSE
DominatorFireAtPercentage=20
[BuildingTypes]
1=CONTROL
2=MARK
3=ANNEX
4=KEEP
5=OWNWATCH
6=ALLYWATCH
7=OUTSIDE
[DEPOT]
Strength=4000
Sight=14
[CONTROL]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
Sight=14
SuperWeapon=DOMINATOR
[MARK]
Strength=200
Points=37
Armor=steel
Owner=Indigo,Ochre
Sight=1
[ANNEX]
Strength=140
Points=91
Armor=steel
Owner=Indigo,Ochre
Sight=1
[KEEP]
Strength=600
Points=500
Armor=steel
Owner=Indigo,Ochre
Sight=1
[OWNWATCH]
Strength=200
Points=61
Armor=steel
Owner=Indigo,Ochre
Sight=1
[ALLYWATCH]
Strength=200
Points=73
Armor=steel
Owner=Indigo,Ochre
Sight=1
[OUTSIDE]
Strength=100
Points=19
Armor=steel
Owner=Indigo,Ochre
Sight=1
[SuperWeaponTypes]
0=DOMINATOR
[DOMINATOR]
Type=PsychicDominator
IsPowered=no
RechargeTime=0.03
DisableableFromShell=no
[Warheads]
1=DOMWH
[DOMWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=1.5
PercentAtMax=100%
AffectsOwner=${c.mask==="enemy-only"?"no":"yes"}
AffectsAllies=${c.mask==="enemy-only"?"no":"yes"}
AffectsEnemies=${c.mask==="no-enemy"?"no":"yes"}
[Animations]
1=SYNTHCLOUD
2=SYNTHPULSE
3=IONRING
[MultiplayerDialogSettings]
AlliesAllowed=yes
[Clear]
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile(["CONTROL","MARK","ANNEX","KEEP","OWNWATCH","ALLYWATCH","OUTSIDE"]
        .map(n=>"["+n+"]\nFoundation=1x1").join("\n")+"\n[SYNTHCLOUD]\nRate=900\nStart=0\nEnd=1\n[SYNTHPULSE]\nRate=900\nStart=0\nEnd=1\n[IONRING]\nRate=900\nStart=0\nEnd=1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored dominator scoring attribution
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
1=30024
2=24019
[Structures]
0=Blue,DEPOT,256,18,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,24,18,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,CONTROL,256,19,20,0,None,0,0,1,Guard,0,0,0,0,0
4=Amber,CONTROL,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
5=Azure,CONTROL,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0
6=${c.victim},MARK,256,24,23,0,None,0,0,1,Guard,0,0,0,0,0
7=${c.victim},ANNEX,256,25,23,0,None,0,0,1,Guard,0,0,0,0,0
8=${c.victim},KEEP,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
9=${c.victim},OUTSIDE,256,28,23,0,None,0,0,1,Guard,0,0,0,0,0
${c.mixed?"10=Azure,OWNWATCH,256,24,24,0,None,0,0,1,Guard,0,0,0,0,0\n11=Blue,ALLYWATCH,256,23,23,0,None,0,0,1,Guard,0,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Dominator ledger,fixture.ini,standard,yes"),()=>defs);
    const humans=[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},
        {name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1},{name:"Azure",countryId:0,colorId:2,startPos:2,teamId:0}];
    const game=GameFactory.create(map as any,terrain,defs,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:3,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:true,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.stock?"none":"extended-169","none");
    const players=humans.map(p=>game.getPlayerByName(p.name)),[blue,amber,azure]=players,caster=game.getPlayerByName(c.caster);
    const neutral=game.getCivilianPlayer();
    game.init(blue);game.start();
    const controllers=players.map(p=>{
        const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,p.name);
        const turns=new SoloPlayTurnManager(game,p,queue,undefined,{recordActions(){}});turns.init();
        return {p,turns,actions:new ActionsApi(game as any,factory,queue,p)};
    });
    const source=controllers.find(x=>x.p===caster)!;
    const subjects=game.world.getAllObjects().filter(o=>["MARK","ANNEX","KEEP","OUTSIDE","OWNWATCH","ALLYWATCH"].includes(o.name)).sort((a,b)=>a.id-b.id);
    const mark=subjects.find(o=>o.name==="MARK")!;
    const providers=players.map(p=>p.getOwnedObjects().find(o=>o.name==="CONTROL")!);
    const worldSw=game.traits.get(SuperWeaponsTrait);
    const ledgers=()=>[...players,neutral].map(p=>({name:p.name,score:p.score,
        buildingsKilled:p.getUnitsKilled(ObjectType.Building),buildingsLost:p.getUnitsLost(ObjectType.Building),
        kills:p.getUnitsKilled(),losses:p.getUnitsLost(),credits:p.credits}));
    const trace:any[]=[],events:any[]=[],phases:any[]=[];
    const swState=()=>players.map(p=>{const w=p.superWeaponsTrait.get("DOMINATOR");return {
        name:p.name,status:w?.status??null,charge:w?.chargeTicks??null,budget:w?.rechargeTicks??null,shots:w?.shotsFired??null};});
    const actorState=()=>subjects.map(o=>({id:o.id,name:o.name,owner:o.owner.name,points:o.rules.points,
        hp:o.healthTrait.getHitPoints(),destroyed:o.isDestroyed,spawned:o.isSpawned,present:game.world.hasObjectId(o.id),
        belongs:players.map(p=>p.getOwnedObjects(true).includes(o)),onTile:game.map.getObjectsOnTile(o.tile).includes(o),cell:[o.tile.rx,o.tile.ry]}));
    const read=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),players:ledgers(),
        sw:swState(),active:worldSw.hasActiveEffect(SuperWeaponType.PsychicDominator),
        effectOwner:worldSw.getEffectAt(0)?.owner?.name??null,subjects:actorState(),providers:providers.map(o=>({id:o.id,hp:o.healthTrait.getHitPoints(),spawned:o.isSpawned})),events:events.slice()});
    game.events.subscribe(EventType.SuperWeaponReady,(e:any)=>{if(e.target.name==="DOMINATOR")events.push({kind:"ready",tick:game.currentTick,owner:e.target.owner.name});});
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{if(e.rules?.name==="DOMINATOR")events.push({kind:"launch",tick:game.currentTick,owner:e.owner.name,cell:[e.atTile.rx,e.atTile.ry],rule:e.rules.name});});
    game.events.subscribe(EventType.TriggerAnim,(e:any)=>{if(["SYNTHCLOUD","SYNTHPULSE","IONRING"].includes(e.name))
        events.push({kind:"anim",tick:game.currentTick,owner:e.sourcePlayer?.name??null,name:e.name});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(subjects.includes(e.target))events.push({kind:"destroy",tick:game.currentTick,id:e.target.id,
        name:e.target.name,owner:e.target.owner.name,points:e.target.rules.points,player:e.attackerInfo?.player?.name??null,
        actor:e.attackerInfo?.obj?.id??null,weapon:e.attackerInfo?.weapon?.name??null,ledger:ledgers()});});
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(subjects.includes(e.gameObject))events.push({kind:"unspawn",tick:game.currentTick,id:e.gameObject.id});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.target.rules.name==="DOMWH")events.push({kind:"impact",tick:game.currentTick,
        owner:e.sourcePlayer?.name??null,actor:e.sourceObject?.id??null,cell:[e.centerTile.rx,e.centerTile.ry],ledger:ledgers()});});
    const step=(controller=controllers[0])=>{controller.turns.doGameTurn(game.currentTick*controller.turns.getTurnMillis());trace.push(read());};
    const until=(p:()=>boolean,msg:string,controller=controllers[0],max=300)=>{for(let i=0;i<max&&!p();i++)step(controller);if(!p())throw Error(msg+" "+JSON.stringify(read()));};
    const sample=(name:string)=>phases.push({name,...read()});
    try{
        sample("initial");
        until(()=>players.every(p=>p.superWeaponsTrait.get("DOMINATOR")?.status===SuperWeaponStatus.Ready),"Actual charge did not complete");
        sample("ready");
        source.actions.activateSuperWeapon("DOMINATOR",{rx:mark.tile.rx,ry:mark.tile.ry});
        step(source);sample("launched");
        until(()=>events.some(e=>e.kind==="impact"),"Actual effect never detonated");sample("impact");
        for(let i=0;i<40;i++)step();sample("settled");
        return {case:c.name,caster:c.caster,local:game.localPlayer?.name??null,allies:[game.alliances.areAllied(blue,azure),game.alliances.areAllied(blue,amber)],
            meta:{damage:game.rules.general.dominatorDamage,warhead:game.rules.general.dominatorWarhead,
                spread:game.rules.getWarhead("DOMWH").cellSpread,affectsOwner:game.rules.getWarhead("DOMWH").affectsOwner,
                affectsAllies:game.rules.getWarhead("DOMWH").affectsAllies,affectsEnemies:game.rules.getWarhead("DOMWH").affectsEnemies,
                providers:providers.map(o=>({id:o.id,owner:o.owner.name,rule:o.rules.superWeapon})),
                sourceType:source.p.superWeaponsTrait.get("DOMINATOR").rules.type},
            phases,trace,events};
    }finally{controllers.forEach(x=>x.turns.dispose());game.dispose();}
}
