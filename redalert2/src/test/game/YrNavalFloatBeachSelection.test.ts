import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { GameModeType } from "@/game/ini/GameModeType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionType } from "@/game/action/ActionType";
import { EventType } from "@/game/event/EventType";
import { AttackOrder } from "@/game/order/AttackOrder";
import { OrderType } from "@/game/order/OrderType";
import { ArmorType } from "@/game/type/ArmorType";
import { LandType } from "@/game/type/LandType";
import { SpeedType } from "@/game/type/SpeedType";
import { NavalTargeting } from "@/game/type/NavalTargeting";
import { LocomotorType } from "@/game/type/LocomotorType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { WeaponType } from "@/game/WeaponType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { YR_ORDINARY_AREA_ARMOR_POLICY, type YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { YR_ORDINARY_NAVAL_FLOATBEACH_POLICY } from "@/game/rules/YrOrdinaryNavalFloatBeachPolicy";
import type { MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
import { art, rules, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { findOwnedTargetOrderTick, readOwnedWeaponDamageEvidence,
    type OwnedWeaponDamageEvidence } from "@/test/helpers/OwnedWeaponDamageEvidence";

// Independent authored test content only. Native source-derived expected slot
// for ordinary direct, nonorganic FloatBeach vehicle target in actual water,
// NavalTargeting=4 and both ordinary weapons otherwise viable/positive.
// No C4/parasite/hidden target/native binary/installed-content assumption.
const hp=1000, actorCell=[22,21], waterCell=[24,25], landCell=[24,21];
const selectedYr:YrAreaArmorProfile=Object.freeze({id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge});
const slotNames=["primary","secondary"] as const;
const weaponNames=["NavalPrimaryProbe","NavalSecondaryProbe"] as const;
const warheadNames=["NavalPrimaryWH","NavalSecondaryWH"] as const;
const rawDamage=[11,23] as const;
type Slot=typeof slotNames[number];
interface ProbeOptions {
    speed?: "FloatBeach"|"Float";
    water?: boolean;
    organic?: boolean;
    mode?: 4|5;
    profile?: YrAreaArmorProfile|null;
    engineer?: MultiEngineerPolicy;
    npatch?: NpatchEdition;
    phobos?: PhobosEdition;
    expectedAreaPolicy?: "legacy"|typeof YR_ORDINARY_AREA_ARMOR_POLICY;
    primaryVerse?: number;
    secondaryVerse?: number;
    secondaryNeverUse?: boolean;
    secondaryMask?: boolean;
    canRetaliate?: boolean;
    force?: boolean;
    expectNoAttack?: boolean;
}
function scenario(options:ProbeOptions={}) {
    const speed=options.speed??"FloatBeach", water=options.water??true, organic=options.organic??false, mode=options.mode??4;
    const profile=options.profile===null?undefined:options.profile??selectedYr;
    const engineer=options.engineer??"legacy",npatch=options.npatch??"none",phobos=options.phobos??"none";
    const targetCell=water?waterCell:landCell;
    const verses=[options.primaryVerse??100, options.secondaryVerse??100];
    const force=options.force??false, orderType=force?OrderType.ForceAttack:OrderType.Attack;
    const cfg=rules.clone().mergeWith(new IniFile([
        "[Indigo]","Armor=1.0","Firepower=1.0","[Ochre]","Armor=1.0","Firepower=1.0",
        "[VehicleTypes]","1=HULLTARGET",
        "[VAN]","Strength="+hp,"Armor=steel","Owner=Indigo,Ochre","Speed=6","ROT=100","Turret=yes","Sight=18",
        "Primary="+weaponNames[0],"Secondary="+weaponNames[1],"NavalTargeting="+mode,"LandTargeting=0",
        "Naval=no","Natural=no","Organic=no","C4=no","MovementZone=Normal","SpeedType=Track",
        "Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}","CanPassiveAquire=no","CanRetaliate="+(options.canRetaliate?"yes":"no"),"IsSelectableCombatant=yes",
        "[HULLTARGET]","Strength="+hp,"Armor=light","Owner=Indigo,Ochre","Speed=6","ROT=100","Sight=6",
        "Naval=yes","Underwater=no","Cloakable=no","Organic="+(organic?"yes":"no"),"Natural=no","Unnatural=no",
        "MovementZone=Amphibious","SpeedType="+speed,"Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}",
        "CanPassiveAquire=no","CanRetaliate=no","LegalTarget=yes","IsSelectableCombatant=yes",
        ...weaponNames.flatMap((name,i)=>["["+name+"]","Damage="+rawDamage[i],"Range=12","ROF=600","Speed=100","Burst=1","Projectile=NavalInstant","Warhead="+warheadNames[i],...(i===1&&options.secondaryNeverUse?["NeverUse=yes"]:[]),...(i===1&&options.secondaryMask?["CanTarget=Land"]:[])]),
        "[Warheads]","1="+warheadNames[0],"2="+warheadNames[1],
        ...warheadNames.flatMap((name,i)=>["["+name+"]","Verses=100%,100%,100%,"+verses[i]+"%,100%,100%,100%,100%,100%,100%,100%",
            "CellSpread=0","PercentAtMax=1","AffectsOwner=no","AffectsAllies=no","Wall=no"]),
        "[NavalInstant]","Inviso=yes","AG=yes","AA=no","Arcing=no","Inaccurate=no",
        "[DEPOT]","Strength=1000",
        "[Clear]","Track=100%","Wheel=100%","Foot=100%","Float=0%","FloatBeach=100%",
        "[Water]","Track=0%","Wheel=0%","Foot=0%","Float=100%","FloatBeach=100%",
    ].join("\n")));
    const gfx=art.clone().mergeWith(new IniFile("[HULLTARGET]\nVoxel=yes\n"));
    const map=new MapFile().fromString([
        "[Basic]","Name=Authored direct naval FloatBeach weapon selection","MultiplayerOnly=yes",
        "[Map]","Size=0,0,24,24","LocalSize=2,3,19,18","Theater=SNOW",
        "[IsoMapPack5]","[OverlayPack]","1="+solidOverlayPack(255),"[OverlayDataPack]","1="+solidOverlayPack(0),
        "[Waypoints]","0=19019","1=22030",
        "[Structures]","0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0",
        "1=Amber,DEPOT,256,30,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "[Units]","0=Blue,VAN,256,"+actorCell.join(",")+",64,Guard,None,0,0,0,0,0,0",
        "1=Amber,HULLTARGET,256,"+targetCell.join(",")+",64,Guard,None,0,0,0,0,0,0",
    ].join("\n")+"\n");
    // Real MapFile tiles read by actual GameMap. No position/zone injection
    // after game construction. Synthetic art/terrain descriptors only.
    for(const tile of map.tiles)if(tile&&tile.ry>=23)tile.tileNum=1;
    map.maxTileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Authored,fixture.ini,standard,yes"),()=>cfg);
    expect(modes.getById(1).type).toBe(GameModeType.Battle);
    const game=GameFactory.create(map as any,terrain,cfg,gfx,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
            cratesAppear:false,superWeapons:false,humanPlayers:[
                {name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},
                {name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1},
            ],aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,engineer,npatch,phobos,undefined,profile);
    let turns:SoloPlayTurnManager|undefined;
    try {
        const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
        game.init(blue);game.start();
        expect(game.rules.multiEngineerPolicy).toBe(engineer);
        expect(game.rules.npatchEdition).toBe(npatch);expect(game.rules.phobosEdition).toBe(phobos);
        // Separately versioned policies share the immutable mounted profile,
        // not map/lobby/replay options. Zero spread holds the area armor path.
        expect(game.rules.yrOrdinaryAreaArmorPolicy).toBe(options.expectedAreaPolicy??YR_ORDINARY_AREA_ARMOR_POLICY);
        expect(game.rules.yrOrdinaryNavalFloatBeachPolicy).toBe(options.expectedAreaPolicy==="legacy"?"legacy":YR_ORDINARY_NAVAL_FLOATBEACH_POLICY);
        expect(game.gameOpts.ordinaryNavalAi).toBeUndefined();
        expect(blue.isAi).toBe(false);expect(amber.isAi).toBe(false);
        expect(game.alliances.areAllied(blue,amber)).toBe(false);
        const actor=blue.getOwnedObjects().find((o:any)=>o.name==="VAN"&&o.tile.rx===actorCell[0]&&o.tile.ry===actorCell[1]) as any;
        const target=amber.getOwnedObjects().find((o:any)=>o.name==="HULLTARGET"&&o.tile.rx===targetCell[0]&&o.tile.ry===targetCell[1]) as any;
        if(!actor||!target)throw Error("Missing actual authored actor/target");
        expect(actor.owner).toBe(blue);expect(target.owner).toBe(amber);
        expect(game.areFriendly(actor,target)).toBe(false);
        expect(actor.isSpawned&&target.isSpawned&&actor.isVehicle()&&target.isVehicle()).toBe(true);
        expect(actor.zone).toBe(ZoneType.Ground);
        expect(target.zone).toBe(water?ZoneType.Water:ZoneType.Ground);
        expect(target.tile.landType).toBe(water?LandType.Water:LandType.Clear);
        expect(target.tile.terrainType).toBe(water?TerrainType.Water:TerrainType.Clear);
        expect(target.tile.rampType).toBe(0);expect(target.onBridge).toBe(false);
        expect(target.tile.onBridgeLandType).toBeUndefined();
        expect(actor.rules.navalTargeting).toBe(mode===4?NavalTargeting.SealSpecial:NavalTargeting.NavalAll);
        expect(actor.rules.canRetaliate).toBe(options.canRetaliate??false);
        expect(actor.owner.isCombatant()).toBe(true);expect(target.owner.isCombatant()).toBe(true);
        expect(target.rules.naval).toBe(true);expect(target.rules.organic).toBe(organic);
        expect(target.rules.speedType).toBe(speed==="FloatBeach"?SpeedType.FloatBeach:SpeedType.Float);
        expect(target.rules.locomotor).toBe(LocomotorType.Ship);
        expect(game.map.terrain.getPassableSpeed(target.tile,target.rules.speedType,false,false,[target])).toBeGreaterThan(0);
        expect(game.map.getGroundObjectsOnTile(target.tile)).toContain(target);
        expect(target.rules.armor).toBe(ArmorType.Light);
        expect(target.primaryWeapon).toBeUndefined();expect(target.secondaryWeapon).toBeUndefined();
        expect(target.rules.underwater).toBe(false);expect(target.submergibleTrait).toBeUndefined();
        expect(target.cloakableTrait?.isCloaked()??false).toBe(false);
        expect(target.invulnerableTrait.isActive()).toBe(false);expect(target.phobosShieldTrait?.isActive?.()??false).toBe(false);
        expect(actor.veteranLevel).toBe(VeteranLevel.None);expect(target.veteranLevel).toBe(VeteranLevel.None);
        expect(actor.veteranTrait.getVeteranDamageMultiplier()).toBe(1);expect(target.veteranTrait.getVeteranArmorMultiplier()).toBe(1);
        expect(actor.crateBonuses.firepower).toBe(1);expect(target.crateBonuses.armor).toBe(1);
        const weapons=[actor.primaryWeapon,actor.secondaryWeapon];
        expect(weapons[0]).toBeDefined();expect(weapons[1]).toBeDefined();expect(weapons[0]).not.toBe(weapons[1]);
        const rangeHelper=new RangeHelper(game.map.tileOccupation as any);
        for(let i=0;i<2;i++){
            const w=weapons[i];
            expect(w.type).toBe(i===0?WeaponType.Primary:WeaponType.Secondary);
            expect(w.rules.name.toLowerCase()).toBe(weaponNames[i].toLowerCase());
            expect(w.warhead.rules.name.toLowerCase()).toBe(warheadNames[i].toLowerCase());
            expect(w.rules.damage).toBe(rawDamage[i]);expect(w.warhead.rules.cellSpread).toBe(0);
            expect(w.warhead.rules.verses.get(ArmorType.Light)).toBe(verses[i]/100);
            expect(actor.attackTrait.canTargetArmor(w.warhead.rules,target,{forceFire:force,passiveAcquire:false,retaliate:false})).toBe(verses[i]>0);
            expect(w.rules.neverUse).toBe(i===1&&!!options.secondaryNeverUse);
            expect(w.rules.hasAuthoredPhobosTargetSelection()).toBe(i===1&&!!options.secondaryMask);
            expect(w.projectileRules.inviso&&w.projectileRules.isAntiGround&&!w.projectileRules.isAntiAir).toBe(true);
            expect(rangeHelper.isInWeaponRange(actor,target,w,game.rules)).toBe(true);
        }
        expect(actor.attackTrait.getAvailableWeapons(actor,false,false)).toEqual(options.secondaryNeverUse?[weapons[0]]:weapons);
        const snapshot=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),tile:[o.tile.rx,o.tile.ry],
            position:o.position.worldPosition.toArray(),zone:o.zone});
        const f=new ActionFactory(), q=new ActionQueue();new ActionFactoryReg().register(f,game,blue.name);
        const actions=new ActionsApi(game as any,f,q,blue);
        const records:any[]=[];
        turns=new SoloPlayTurnManager(game,blue,q,undefined,{recordActions(tick,items){
            for(const a of items)records.push({tick,playerId:blue.playerListIndex,actionType:a.actionType,data:a.serialize()});
        }});turns.init();
        const fires:any[]=[],projectiles:any[]=[],impacts:any[]=[],hits:(OwnedWeaponDamageEvidence&{slot:Slot;targetId:number;tick:number})[]=[];
        const weaponSlot=(w:any)=>weapons.indexOf(w);
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{
            if(e.gameObject!==actor)return;
            const i=weaponSlot(e.weapon);if(i<0)throw Error("Actor fired an unrecognized weapon");
            fires.push({tick:game.currentTick,slot:slotNames[i],weapon:e.weapon.rules.name,
                targetId:actor.attackTrait.currentTarget?.obj?.id??null});
        });
        game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
            const p=e.gameObject;if(!p.isProjectile?.()||p.fromObject!==actor)return;
            const i=weaponSlot(p.fromWeapon);if(i<0)throw Error("Incorrect real projectile provenance");
            projectiles.push({tick:game.currentTick,id:p.id,slot:slotNames[i],exactTarget:p.target.obj===target,
                raw:p.fromWeapon.rules.damage,baseMultiplier:p.baseDamageMultiplier,baseBonus:p.baseDamageBonus,veteranDamageMultiplier:p.veteranDamageMult});
        });
        game.events.subscribe(EventType.InflictDamage,(e:any)=>{
            if(e.target!==target)return;
            const i=weaponSlot(e.attacker?.weapon);if(i<0)throw Error("Unexpected concrete weapon at actual damage event");
            const evidence=readOwnedWeaponDamageEvidence(e,actor,target,weapons[i],weapons[i].rules.name);
            if(!evidence)throw Error("Invalid actual actor/weapon/body HP loss witness");
            hits.push({...evidence,slot:slotNames[i],targetId:target.id,tick:game.currentTick});
        });
        game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
            if(e.sourceObject!==actor)return;
            const i=weapons.findIndex(w=>w.warhead===e.target);if(i<0)throw Error("Incorrect concrete warhead");
            impacts.push({slot:slotNames[i],tick:game.currentTick,exactOwner:e.sourcePlayer===blue,
                cell:[e.centerTile?.rx,e.centerTile?.ry],zone:e.zone,position:e.position.toArray()});
        });
        const step=()=>turns!.doGameTurn(game.currentTick*turns!.getTurnMillis());
        const visible=()=>!game.mapShroudTrait.getPlayerShroud(blue).isShrouded(target.tile,target.tileElevation);
        for(let i=0;i<20&&!visible();i++)step();
        expect(visible()).toBe(true);expect(fires).toHaveLength(0);expect(hits).toHaveLength(0);
        const beforeActor=snapshot(actor),beforeTarget=snapshot(target);
        expect(beforeActor.hp).toBe(hp);expect(beforeTarget.hp).toBe(hp);
        expect(beforeActor.tile).toEqual(actorCell);expect(beforeTarget.tile).toEqual(targetCell);
        // Existing real read-only targeting admission, not used to prescribe
        // which weapon fires. Actual submitted Attack action decides that.
        const beforeHash=game.getHash(),targeting=weapons.map(w=>w.targeting.canTarget(target,target.tile,game,force,false));
        const targetRef=game.createTarget(target,target.tile);
        const selected=actor.attackTrait.selectWeaponVersus(actor,targetRef,game,force,false,false,!force);
        const queriedIndex=weaponSlot(selected);
        const passiveTargeting=weapons.map(w=>w.targeting.canTarget(target,target.tile,game,false,true));
        const passiveSlot=weaponSlot(actor.attackTrait.selectWeaponVersus(actor,targetRef,game,false,true));
        const order=new AttackOrder(game,{noIvanBomb:true,forceAttack:force}).set(actor,targetRef);
        expect(order.isValid()&&order.isAllowed()).toBe(!options.expectNoAttack);
        expect(game.getHash()).toBe(beforeHash);
        const orderAt=game.currentTick;actions.orderUnits([actor.id],orderType,target.id);
        if(options.expectNoAttack){
            expect(selected).toBeUndefined();expect(queriedIndex).toBe(-1);
            for(let i=0;i<24;i++)step();
            expect(fires).toHaveLength(0);expect(projectiles).toHaveLength(0);expect(impacts).toHaveLength(0);expect(hits).toHaveLength(0);
            const orderTick=findOwnedTargetOrderTick(records,{playerId:blue.playerListIndex,minimumTick:orderAt,actorId:actor.id,targetId:target.id,
                selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:orderType});
            // Ordinary invalid Attack retains the engine's existing movement
            // fallback; that is not a shot. Preserve actual approach state,
            // own HP, no WeaponFire/projectile/impact and target body unchanged.
            const afterActor=snapshot(actor),afterTarget=snapshot(target);
            expect(orderTick).toBeDefined();expect(afterActor.hp).toBe(beforeActor.hp);expect(afterActor.zone).toBe(ZoneType.Ground);
            expect(afterActor.tile).toEqual([23,21]);expect(afterActor.position).toEqual([5961.708923076923,0,5504]);expect(afterTarget).toEqual(beforeTarget);
            return {slot:null,loss:0,targeting,passiveTargeting,passiveSlot,hash:game.getHash(),orderTick,beforeActor,beforeTarget,afterActor,afterTarget};
        }
        expect(queriedIndex).toBeGreaterThanOrEqual(0);
        for(let i=0;i<180&&!impacts.length;i++)step();
        expect(fires).toHaveLength(1);expect(projectiles).toHaveLength(1);expect(impacts).toHaveLength(1);expect(hits).toHaveLength(1);
        const firedSlot=fires[0].slot as Slot;const index=slotNames.indexOf(firedSlot);
        expect(index).toBe(queriedIndex);expect(targeting[index]).toBe(true);expect(fires[0].targetId).toBe(target.id);
        expect(projectiles[0]).toMatchObject({slot:firedSlot,exactTarget:true,raw:rawDamage[index],baseMultiplier:1,baseBonus:0,veteranDamageMultiplier:1});
        expect(impacts[0]).toMatchObject({slot:firedSlot,exactOwner:true,cell:targetCell,zone:water?ZoneType.Water:ZoneType.Ground,position:beforeTarget.position});
        const orderTick=findOwnedTargetOrderTick(records,{playerId:blue.playerListIndex,minimumTick:orderAt,actorId:actor.id,targetId:target.id,
            selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:orderType});
        expect(orderTick).toBeDefined();expect(orderTick!).toBeLessThanOrEqual(fires[0].tick);
        expect(fires[0].tick).toBeLessThanOrEqual(impacts[0].tick);expect(hits[0].tick).toBe(impacts[0].tick);
        const afterActor=snapshot(actor),afterTarget=snapshot(target),loss=beforeTarget.hp-afterTarget.hp;
        expect(afterActor).toEqual(beforeActor);
        expect(afterTarget).toEqual({...beforeTarget,hp:hp-rawDamage[index]});
        expect(hits[0]).toMatchObject({slot:firedSlot,targetId:target.id,hpBefore:hp,hpAfter:afterTarget.hp,
            appliedDamage:rawDamage[index],hpLost:loss,maxHp:hp});
        return {slot:firedSlot,loss,targeting,passiveTargeting,passiveSlot,beforeActor,beforeTarget,afterActor,afterTarget,
            fires,projectiles,impacts,hits,orderTick,hash:game.getHash(),tick:game.currentTick,
            wires:records.map(r=>({...r,data:Array.from(r.data)}))};
    }finally{turns?.dispose();game.dispose();}
}

test("actual ordinary Float Water hull, mode4 existing secondary control",()=>{
    const r=scenario({speed:"Float"});expect([r.slot,r.loss]).toEqual(["secondary",23]);expect(r.targeting).toEqual([false,true]);
});
test("actual identical FloatBeach Water hull, mode5 permissive ordinary weapon control",()=>{
    const r=scenario({mode:5});expect([r.slot,r.loss]).toEqual(["primary",11]);expect(r.targeting).toEqual([true,true]);
});
test("actual organic FloatBeach Water hull, mode4 existing primary control",()=>{
    const r=scenario({organic:true});expect([r.slot,r.loss]).toEqual(["primary",11]);expect(r.targeting).toEqual([true,false]);
});
test("actual FloatBeach hull on allowed Clear cell, ordinary LandTargeting primary control",()=>{
    const r=scenario({water:false});expect([r.slot,r.loss]).toEqual(["primary",11]);expect(r.targeting).toEqual([true,true]);
});
const excluded:[string,ProbeOptions][]=[
    ["unmarked direct GameFactory",{profile:null}],
    ["selected RA2",{profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}}],
    ["selected Mental Omega / Ares",{profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},engineer:"ares-authored"}],
    ["named YR mod",{profile:{...selectedYr,activeMod:"authored-reference-mod"}}],
    ["inconsistent selected active engine",{profile:{...selectedYr,activeEngine:EngineType.RedAlert2}}],
    ["selected alternate runtime",{profile:{...selectedYr,extensionRuntime:"ares"}}],
    ["nonlegacy engineer policy",{engineer:"ares-authored"}],
    ["NPatch",{npatch:"extended-169"}], ["Phobos",{phobos:"0.4.0.2"}],
];
for(const [label,options] of excluded)test("held ordinary FloatBeach Water weapon selection for "+label,()=>{
    const r=scenario({...options,expectedAreaPolicy:"legacy"});expect([r.slot,r.loss]).toEqual(["primary",11]);expect(r.targeting).toEqual([true,false]);
});
for(const [label,options] of [
    ["secondary zero armor",{secondaryVerse:0}], ["secondary negative armor",{secondaryVerse:-100}],
    ["secondary NeverUse",{secondaryNeverUse:true}], ["authored secondary target mask held",{secondaryMask:true}],
    ["retaliation-capable shooter",{canRetaliate:true}], ["real hostile Ctrl ForceAttack",{force:true}],
] as [string,ProbeOptions][])test("held selected YR FloatBeach Water choice: "+label,()=>{
    const r=scenario(options);expect([r.slot,r.loss]).toEqual(["primary",11]);expect(r.targeting).toEqual([true,false]);
    expect(r.passiveTargeting).toEqual([true,false]);expect(r.passiveSlot).toBe(0);
});
test("zero-armor primary remains refused despite a positive secondary: no new fallback attack",()=>{
    const r=scenario({primaryVerse:0,expectNoAttack:true});expect(scenario({primaryVerse:0,expectNoAttack:true})).toEqual(r);expect([r.slot,r.loss]).toEqual([null,0]);expect(r.targeting).toEqual([true,false]);
    expect(r.passiveTargeting).toEqual([true,false]);expect(r.passiveSlot).toBe(-1);
});
test("selected legacy YR mode4 should emit secondary against actual nonorganic FloatBeach Water hull",()=>{
    const first=scenario(),again=scenario();
    // Exact actual world/event/action repeat and controls must pass before
    // the sole intended red. Do not accept a missing attack/projectile/hit
    // or illegal geometry as evidence of a native slot difference.
    expect(again).toEqual(first);
    expect(first.passiveTargeting).toEqual([true,false]);expect(first.passiveSlot).toBe(0);
    console.info("[authored ordinary Water mode4 actual repeated witness] "+JSON.stringify(first));
    // Source-derived native expectation: secondary23. Actual exact6ca and
    // 955 baseline produced primary11; both ordinary controls and repeated
    // concrete wire/projectile/body damage evidence came before the verdict.
    expect({slot:first.slot,loss:first.loss,targeting:first.targeting}).toEqual({slot:"secondary",loss:23,targeting:[false,true]});
});
