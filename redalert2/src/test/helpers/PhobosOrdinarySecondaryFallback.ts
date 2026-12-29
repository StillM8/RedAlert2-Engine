import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { PointerType } from "@/engine/type/PointerType";
import { OrderType } from "@/game/order/OrderType";
import { OrderFactory } from "@/game/order/OrderFactory";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { ActionType } from "@/game/action/ActionType";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { EventType } from "@/game/event/EventType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type FallbackTarget = "hard" | "soft";
export type OrdinarySecondaryConfig = {
    noFallback?: string;
    allowAA?: string;
    stock?: boolean;
    mixed?: boolean;
    primaryNeedsEffect?: boolean;
    noAmmoOverride?: boolean;
    noSecondary?: boolean;
    forceAttack?: boolean;
    attackMove?: boolean;
    raisedHard?: boolean;
    placeBomb?: boolean;
    ivanFallback?: boolean;
};

/** A genuine paid, non-special ordinary human ground vehicle. No state,
 * weapon, HP, task, ownership, ammo, cooldown or position mutation. Commands
 * use normal selected ActionsApi and the existing solo action recorder. */
export function ordinarySecondaryBattle(config: OrdinarySecondaryConfig = {},resume?:Replay) {
    const tags = [
        config.noFallback === undefined ? "" : `NoSecondaryWeaponFallback=${config.noFallback}`,
        config.allowAA === undefined ? "" : `NoSecondaryWeaponFallback.AllowAA=${config.allowAA}`,
        config.noAmmoOverride ? "NoAmmoWeapon=1\nNoAmmoAmount=4" : "",
    ].filter(Boolean).join("\n");
    const ini = rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=.2
CloseEnough=0
[BuildingTypes]
1=FIELD
[DEPOT]
Sight=15
Strength=3000
Power=200
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=500
Cost=100
Power=0
Sight=15
[VehicleTypes]
1=DUAL
2=HARD
3=SOFT
[DUAL]
Strength=300
Armor=steel
Cost=120
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=DEPOT
Speed=7
ROT=10
Sight=15
Turret=yes
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Trainable=no
CanPassiveAquire=no
CanRetaliate=no
Primary=MainProbe
${config.noSecondary ? "" : "Secondary=FallbackProbe"}
Ammo=5
InitialAmmo=5
Reload=300
EmptyReload=300
ReloadAmount=1
EmptyReloadAmount=1
${tags}
[HARD]
Strength=500
Armor=steel
Cost=50
Owner=Indigo,Ochre
TechLevel=-1
Speed=1
Sight=6
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Trainable=no
CanPassiveAquire=no
CanRetaliate=no
[SOFT]
Strength=500
Armor=light
Cost=50
Owner=Indigo,Ochre
TechLevel=-1
Speed=1
Sight=6
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Trainable=no
CanPassiveAquire=no
CanRetaliate=no
[MainProbe]
Damage=13
Range=12
ROF=14
Projectile=Flash
Warhead=MAINWH
Speed=100
FireOnce=yes
Ammo=1
${config.primaryNeedsEffect ? "AttachEffect.RequiredGroups=Marked" : ""}
[FallbackProbe]
Damage=11
Range=12
ROF=14
Projectile=${config.allowAA === "yes" ? "FallbackFlash" : "Flash"}
Warhead=FALLWH
Speed=100
FireOnce=yes
Ammo=1
${config.ivanFallback ? "IvanBomb.Delay=300\nIvanBomb.Damage=17\nIvanBomb.Warhead=DAMAGE\nIvanBomb.AttachSound=AuthoredBombCue" : ""}
[Flash]
Inviso=yes
AG=yes
AA=no
${config.allowAA === "yes" ? "[FallbackFlash]\nInviso=yes\nAG=yes\nAA=yes" : ""}
[Warheads]
1=MAINWH
2=FALLWH
[MAINWH]
Verses=100%,100%,100%,100%,100%,100%,100%,0%,100%,100%,100%
[FALLWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
${config.ivanFallback ? "IvanBomb=yes" : ""}
${config.primaryNeedsEffect ? "[AttachEffectTypes]\n0=Marker\n[Marker]\nDuration=8\nGroups=Marked" : ""}
[Clear]
Track=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[FIELD]\nFoundation=3x2\n[DUAL]\nVoxel=yes\n[HARD]\nVoxel=yes\n[SOFT]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary secondary fallback
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=36036
[Structures]
0=Blue,FIELD,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,HARD,256,26,23,0,Guard,None,0,0,0,0,0,0
1=Amber,SOFT,256,26,26,0,Guard,None,0,0,0,0,0,0
`);
    // Only author initial map metadata before GameFactory. The real map and
    // tile collection create the elevated target; never change a live tile
    // or entity elevation to manufacture the held geometry witness.
    if(config.raisedHard){
        const hardCell=map.tiles.find(tile=>tile.rx===26&&tile.ry===23);
        if(!hardCell)throw Error("authored raised hard cell not present");hardCell.z=1;
    }
    const b=startAuthoredNpatchSkirmish(ini,map,config.mixed?"extended-169":"none",graphics,false,config.stock?"none":"0.4.0.2",1000);
    const {game,local,actions}=b;b.turns.dispose();
    const replay=new Replay();replay.gameOpts=game.gameOpts;replay.gameId=String(game.id);replay.gameTimestamp=game.startTimestamp;
    if(resume){
        if(resume.gameId!==String(game.id)||resume.gameTimestamp!==game.startTimestamp||
            JSON.stringify(resume.gameOpts)!==JSON.stringify(game.gameOpts)||resume.worldState!==undefined||resume.extensionState!==undefined){
            game.dispose();throw Error("ordinary secondary authored command-history header refused");
        }
        replay.actionRecords=resume.actionRecords.map(r=>({...r}));replay.hashCheckpoints=resume.hashCheckpoints.map(r=>({...r}));
    }
    const turns=new SoloPlayTurnManager(game,local,b.queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:b.factory,
    }:undefined);turns.init();
    const factory=local.getOwnedObjects().find(o=>o.name==="FIELD")!;
    const enemy=game.getPlayerByName("Amber");
    const hard=enemy.getOwnedObjects().find(o=>o.name==="HARD")!;
    const soft=enemy.getOwnedObjects().find(o=>o.name==="SOFT")!;
    const queue=local.production.getQueue(QueueType.Vehicles);
    let unit:any;
    const births:any[]=[], shots:any[]=[], hits:any[]=[], bombAttachments:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target?.owner===local&&e.target?.name==="DUAL"){
            births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid,clone:e.cloningSource?.id??null});
            if(resume&&!unit)unit=e.target;
        }
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===unit)shots.push({tick:game.currentTick,id:unit.id,weapon:e.weapon.name,ammo:unit.ammo,cooldown:e.weapon.getCooldownTicks()});
    });
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        if(e.target===hard||e.target===soft)hits.push({tick:game.currentTick,id:e.target.id,attacker:e.attacker?.id??null,bodyDamage:e.damageHitPoints,hp:e.target.healthTrait.getHitPoints()});
    });
    if(config.ivanFallback)game.events.subscribe(EventType.AresIvanBombAttach,(e:any)=>{
        if(e.target===hard)bombAttachments.push({tick:game.currentTick,id:e.target.id,sound:e.soundName,owner:e.player?.name??null});
    });
    const step=(n=1)=>{while(n-->0) turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const read=()=>({tick:game.currentTick,credits:local.credits,queue:QueueStatus[queue.status],id:unit?.id??null,
        paid:unit?.purchaseValue??null,ammo:unit?.ammo??null,hp:unit?.healthTrait.getHitPoints()??null,
        spawned:unit?.isSpawned??false,ground:unit?.zone===ZoneType.Ground,tile:unit?[unit.tile.rx,unit.tile.ry]:null,
        primary:unit?.primaryWeapon?.name??null,secondary:unit?.secondaryWeapon?.name??null,
        cooldowns:[unit?.primaryWeapon?.getCooldownTicks()??null,unit?.secondaryWeapon?.getCooldownTicks()??null],
        hardHP:hard.healthTrait.getHitPoints(),softHP:soft.healthTrait.getHitPoints(),
        tasks:unit?.unitOrderTrait.getTasks().map((t:any)=>({type:t.constructor.name,weapon:t.getWeapon?.()?.name??null}))??[],
        shots:[...shots],hits:[...hits],births:[...births],hash:game.getHash(),...(config.ivanFallback?{
            bomb:hard.tntChargeTrait.captureState(),bombAttachments:[...bombAttachments],bombOwner:hard.tntChargeTrait.getChargeOwner()?.name??null,
        }:{})});
    const wait=(p:()=>boolean,max=1000)=>{for(let n=0;n<max&&!p();n++)step();if(!p())throw Error("ordinary paid dual fixture timeout "+JSON.stringify(read()));};
    const buy=()=>{
        step(5);actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"DUAL",1);step();
        wait(()=>local.getOwnedObjects(true).some(o=>o.name==="DUAL"));unit=local.getOwnedObjects(true).find(o=>o.name==="DUAL")!;
        wait(()=>!factory.factoryTrait.deliveringUnit&&queue.currentSize===0);
        actions.orderUnits([unit.id],OrderType.Move,20,23);step();wait(()=>!unit.unitOrderTrait.hasTasks(),600);
        return read();
    };
    const attempt=(name:FallbackTarget)=>{
        const target=name==="hard"?hard:soft,ref=game.createTarget(target,target.tile);
        const before=read(),recordStart=replay.actionRecords.length;
        const orderType=config.forceAttack?OrderType.ForceAttack:config.attackMove?OrderType.AttackMove:config.placeBomb?OrderType.PlaceBomb:OrderType.Attack;
        const order=new OrderFactory(game,game.map).create(orderType).set(unit,ref);
        // Read the exact production order's selection context. This is a
        // read-only observation; only the later selected dispatch runs it.
        const selected=(order as any).selectWeaponForOrder(unit);
        let recognizedRefusal=false;
        const valid=config.ivanFallback?(order as any).isValid(()=>{recognizedRefusal=true;}):order.isValid(),allowed=order.isAllowed();
        const eligibility={selected:selected?.name??null,valid,allowed,pointer:valid&&allowed?PointerType[order.getPointerType(false,[unit])]:null,
            available:unit.attackTrait.getAvailableWeapons(unit,false,false).map((w:any)=>w.name),
            primaryAA:unit.primaryWeapon.projectileRules.isAntiAir,secondaryAA:unit.secondaryWeapon?.projectileRules.isAntiAir??null,
            secondaryAG:unit.secondaryWeapon?.projectileRules.isAntiGround??null,
            noAmmoSlot:unit.rules.aresUnit?.reload?.noAmmoWeapon??null,noAmmoThreshold:unit.rules.aresUnit?.reload?.noAmmoAmount??null,
            primaryVerse:unit.primaryWeapon.warhead.rules.verses.get(target.rules.armor),secondaryVerse:unit.secondaryWeapon?.warhead.rules.verses.get(target.rules.armor)??null,
            actualHostile:!game.areFriendly(unit,target),actualGround:target.zone===ZoneType.Ground};
        const heldRoute=config.attackMove?{
            rawSelected:unit.attackTrait.selectWeaponVersus(unit,ref,game)?.name??null,
            ordinaryDirectValid:new OrderFactory(game,game.map).create(OrderType.Attack).set(unit,ref).isValid(),
        }:undefined;
        actions.orderUnits([unit.id],orderType,target.id);step();const initial=read();step(63);const after=read();
        const dispatch=replay.actionRecords.slice(recordStart).map(r=>({tick:r.tick,player:r.playerId,type:ActionType[r.actionType],data:[...r.data]}));
        // Decode the actual recorded envelopes through production readers; no synthetic attack/task calls.
        const decoded=replay.actionRecords.slice(recordStart).map(r=>{const a=b.factory.create(r.actionType) as any;a.unserialize(r.data);return {type:ActionType[r.actionType],unitIds:a.unitIds,order: a.orderType===undefined?undefined:OrderType[a.orderType],targetId:a.target?.obj?.id??null};});
        actions.orderUnits([unit.id],OrderType.Stop);step();wait(()=>!unit.unitOrderTrait.hasTasks(),100);step(10);
        return {name,target:target.id,eligibility,before,initial,after,dispatch,decoded,shotDelta:after.shots.slice(before.shots.length),damageDelta:after.hits.slice(before.hits.length),...(heldRoute?{heldRoute}:{}),...(config.ivanFallback?{recognizedRefusal}:{})};
    };
    const geometry=(name:FallbackTarget)=>{
        const point=(obj:any)=>({tile:[obj.tile.rx,obj.tile.ry],z:obj.tile.z,ramp:obj.tile.rampType,relative:obj.tileElevation,
            canonical:game.map.tiles.getByMapCoords(obj.tile.rx,obj.tile.ry)===obj.tile,inBounds:game.map.isWithinBounds(obj.tile),
            onBridge:obj.onBridge,bridge:!!game.map.tileOccupation.getBridgeOnTile(obj.tile)});
        return {source:point(unit),target:point(name==="hard"?hard:soft)};
    };
    return {buy,attempt,read,step,geometry,game,local,history(){replay.finish(game.currentTick);return replay.serialize();},
        dispose(){turns.dispose();game.dispose();}};
}
