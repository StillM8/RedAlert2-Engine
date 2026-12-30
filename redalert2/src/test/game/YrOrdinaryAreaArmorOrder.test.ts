import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { EngineType } from "@/engine/EngineType";
import { YR_ORDINARY_AREA_ARMOR_POLICY, type YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
import type { MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import { MapFile } from "@/data/MapFile";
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
import { OrderType } from "@/game/order/OrderType";
import { Coords } from "@/game/Coords";
import { ArmorType } from "@/game/type/ArmorType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { art, rules, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { findOwnedTargetOrderTick, readOwnedWeaponDamageEvidence,
    type OwnedWeaponDamageEvidence } from "@/test/helpers/OwnedWeaponDamageEvidence";

// Independently authored fixture, no installed rules/maps/assets.
// Native YR 1.001 ordinary positive, non-forced damage source observation.
// Not a RA2 retail parity claim; see docs/YrOrdinaryAreaArmorOrder.md.
const rawDamage=11, hp=1000, weaponName="EdgeFalloffGun", warheadName="EdgeFalloffWH";
const targetType="EDGETANK";
const cells=[[26,22],[26,23],[26,24]] as const;
const kinds=["center","edge","outside"] as const;
type Kind=typeof kinds[number];

const selectedYr: YrAreaArmorProfile = Object.freeze({id:"yr", engine:EngineType.YurisRevenge, activeEngine:EngineType.YurisRevenge});
interface ScenarioOptions {
    profile?: YrAreaArmorProfile | null;
    npatch?: NpatchEdition;
    phobos?: PhobosEdition;
    engineer?: MultiEngineerPolicy;
    victimRank?: boolean;
    houseArmor?: string;
    maxDamage?: string;
    effectful?: boolean;
    expectedPolicy?: "legacy" | typeof YR_ORDINARY_AREA_ARMOR_POLICY;
}
function scenario(verses:75|100, spread:0|1, options: ScenarioOptions = {}) {
    const profile = options.profile === null ? undefined : options.profile ?? selectedYr;
    const npatch = options.npatch ?? "none", phobos = options.phobos ?? "none", engineer = options.engineer ?? "legacy";
    const expectedPolicy = options.expectedPolicy ?? YR_ORDINARY_AREA_ARMOR_POLICY;
    const cfg=rules.clone(), gfx=art.clone();
    cfg.mergeWith(new IniFile([
        "[Indigo]","Armor=1.0","Firepower=1.0",
        "[Ochre]","Armor="+(options.houseArmor??"1.0"),"Firepower=1.0",
        "[General]","VeteranArmor=2","VeteranRatio=1","VeteranCap=2",
        "[CombatDamage]","MaxDamage="+(options.maxDamage??"1000"),
        "[VehicleTypes]","1="+targetType,
        "[VAN]","Strength="+hp,"Armor=steel","SpeedType=Track","MovementZone=Normal",
        "ROT=100","Turret=yes","Sight=18","Primary="+weaponName,
        "CanPassiveAquire=no","IsSelectableCombatant=yes",
        "["+targetType+"]","Strength="+hp,"Armor=light","Owner=Indigo,Ochre",
        "Speed=6","SpeedType=Track","MovementZone=Normal","ROT=100","Sight=6","VeteranAbilities=STRONGER",
        "IsSelectableCombatant=yes","CanPassiveAquire=no","Naval=no","Underwater=no","Organic=no",
        "Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}",
        "["+weaponName+"]","Damage="+rawDamage,"ROF=600","Burst=1","Range=12","Speed=100",
        "Projectile=EdgeInstant","Warhead="+warheadName,
        "[Warheads]","1="+warheadName,
        "["+warheadName+"]",
        "Verses=100%,100%,100%,"+verses+"%,100%,100%,100%,100%,100%,100%,100%",
        "CellSpread="+spread,"PercentAtMax=0.5","AffectsAllies=no","AffectsOwner=no","Wall=no",
        ...(options.effectful?["AllowZeroDamage=yes","EffectsRequireDamage=yes"]:[]),
        "[EdgeInstant]","Inviso=yes","AG=yes","AA=no","Arcing=no","Inaccurate=no",
        "[DEPOT]","Strength=1000","[Clear]","Track=100%","Wheel=100%",
    ].join("\n")));
    gfx.mergeWith(new IniFile("["+targetType+"]\nVoxel=yes\n"));
    const map=new MapFile().fromString([
        "[Basic]","Name=Authored ordinary area armor ordering","MultiplayerOnly=yes",
        "[Map]","Size=0,0,24,24","LocalSize=2,3,19,18","Theater=SNOW",
        "[IsoMapPack5]","[OverlayPack]","1="+solidOverlayPack(255),
        "[OverlayDataPack]","1="+solidOverlayPack(0),
        "[Waypoints]","0=19019","1=26026",
        "[Structures]","0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0",
        "1=Amber,DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0",
        "[Units]","0=Blue,VAN,256,23,22,64,Guard,None,0,0,0,0,0,0",
        ...cells.map(([x,y],i)=>(i+1)+"=Amber,"+targetType+",256,"+x+","+y+",64,Guard,None,"+(options.victimRank?1:0)+",0,0,0,0,0"),
    ].join("\n")+"\n");
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Capture,local.ini,standard,yes"),()=>cfg);
    expect(modes.getById(1).type).toBe(GameModeType.Battle);
    // Explicit mounted-profile context and independent authored game data. No
    // AI, pregranted visibility or scripted damage.
    const game=GameFactory.create(map as any,terrain,cfg,gfx,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,
            shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
            humanPlayers:[
                {name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},
                {name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1},
            ],aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),
        undefined,engineer,npatch,phobos,undefined,profile);
    let turns:SoloPlayTurnManager|undefined;
    try {
        const blue=game.getPlayerByName("Blue"), amber=game.getPlayerByName("Amber");
        game.init(blue);game.start();
        expect(game.rules.multiEngineerPolicy).toBe(engineer);
        expect(game.rules.npatchEdition).toBe(npatch);
        expect(game.rules.phobosEdition).toBe(phobos);
        expect(game.rules.yrOrdinaryAreaArmorPolicy).toBe(expectedPolicy);
        expect(game.gameOpts.ordinaryNavalAi).toBeUndefined();
        expect(game.gameOpts.cratesAppear).toBe(false);
        const objects=game.world.getAllObjects() as any[];
        const shooter=objects.find(o=>o.name==="VAN"&&o.owner===blue&&o.tile.rx===23&&o.tile.ry===22);
        const targets=cells.map(([x,y])=>objects.find(o=>o.name===targetType&&o.owner===amber&&o.tile.rx===x&&o.tile.ry===y));
        if(!shooter||targets.some(o=>!o))throw Error("Missing exact authored ordinary tank objects");
        const [center]=targets, weapon=shooter.primaryWeapon;
        expect(weapon?.rules.name.toLowerCase()).toBe(weaponName.toLowerCase());
        expect(weapon.warhead.rules.name.toLowerCase()).toBe(warheadName.toLowerCase());
        expect(weapon.rules.damage).toBe(rawDamage);
        expect(weapon.warhead.rules.cellSpread).toBe(spread);
        expect(weapon.warhead.rules.percentAtMax).toBe(0.5);
        expect(weapon.warhead.rules.verses.get(ArmorType.Light)).toBe(verses/100);
        expect(weapon.projectileRules.inviso).toBe(true);
        expect(shooter.veteranLevel).toBe(VeteranLevel.None);
        expect(shooter.veteranTrait.getVeteranDamageMultiplier()).toBe(1);
        expect(shooter.crateBonuses.firepower).toBe(1);
        const snapshot=(o:any)=>({
            id:o.id,hp:o.healthTrait.getHitPoints(),
            position:o.position.worldPosition.toArray() as [number,number,number],
            tile:[o.tile.rx,o.tile.ry],zone:o.zone,
            veteran:o.veteranLevel,veteranArmor:o.veteranTrait.getVeteranArmorMultiplier(),
            crateArmor:o.crateBonuses.armor,protected:o.invulnerableTrait.isActive(),
            shield:o.phobosShieldTrait?.isActive?.()??false,
        });
        const sampleTargets=()=>targets.map(snapshot);
        const before=sampleTargets();
        expect(before.every(o=>o.hp===hp&&o.zone===ZoneType.Ground&&o.veteran===(options.victimRank?VeteranLevel.Veteran:VeteranLevel.None)&&
            o.veteranArmor===(options.victimRank?2:1)&&o.crateArmor===1&&!o.protected&&!o.shield)).toBe(true);
        expect(targets.every(o=>o.rules.armor===ArmorType.Light&&!o.rules.organic&&
            !o.rules.naval&&!o.rules.underwater&&!o.primaryWeapon&&!o.secondaryWeapon&&!o.onBridge)).toBe(true);
        expect(before.map(o=>o.tile)).toEqual(cells);
        const delta=(p:readonly number[],q:readonly number[])=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
        expect(before.every(o=>o.position[1]===before[0].position[1])).toBe(true);
        expect(Coords.LEPTONS_PER_TILE).toBe(256);
        expect(before.map(o=>delta(o.position,before[0].position))).toEqual([0,256,512]);

        const factory=new ActionFactory(), queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,blue.name);
        const actions=new ActionsApi(game as any,factory,queue,blue);
        const records:any[]=[];
        turns=new SoloPlayTurnManager(game,blue,queue,undefined,{
            recordActions(tick,actions){for(const a of actions) records.push({
                tick,playerId:blue.playerListIndex,actionType:a.actionType,data:a.serialize(),
            });},
        });
        turns.init();
        const fires:any[]=[], projectiles:any[]=[], impacts:any[]=[];
        const hits:(OwnedWeaponDamageEvidence&{kind:Kind;targetId:number;tick:number;position:number[]})[]=[];
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{
            if(e.gameObject===shooter) fires.push({
                tick:game.currentTick,exactWeapon:e.weapon===weapon,weapon:e.weapon.rules.name,
            });
        });
        game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
            const p=e.gameObject;
            if(p.isProjectile?.()&&p.fromObject===shooter) projectiles.push({
                tick:game.currentTick,id:p.id,exactWeapon:p.fromWeapon===weapon,
                exactTarget:p.target.obj===center,raw:p.fromWeapon.rules.damage,
                baseMultiplier:p.baseDamageMultiplier,baseBonus:p.baseDamageBonus,
                veteranDamageMultiplier:p.veteranDamageMult,
            });
        });
        game.events.subscribe(EventType.InflictDamage,(e:any)=>{
            const i=targets.indexOf(e.target);
            if(i<0)return;
            const evidence=readOwnedWeaponDamageEvidence(e,shooter,e.target,weapon,weapon.rules.name);
            if(!evidence)throw Error("Expected exact ordinary projectile attacker/weapon & HP event provenance");
            hits.push({...evidence,kind:kinds[i],targetId:e.target.id,tick:game.currentTick,
                position:e.target.position.worldPosition.toArray()});
        });
        game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
            if(e.sourceObject===shooter)impacts.push({
                tick:game.currentTick,exactWarhead:e.target===weapon.warhead,
                zone:e.zone,cell:[e.centerTile?.rx,e.centerTile?.ry],
                position:e.position.toArray(),victims:sampleTargets(),
            });
        });
        const step=()=>turns!.doGameTurn(game.currentTick*turns!.getTurnMillis());
        const visible=()=>!game.mapShroudTrait.getPlayerShroud(blue).isShrouded(center.tile,center.tileElevation);
        for(let t=0;t<20&&!visible();t++)step();
        expect(visible()).toBe(true);
        const orderAt=game.currentTick;
        actions.orderUnits([shooter.id],OrderType.Attack,center.id);
        for(let i=0;i<180&&!impacts.length;i++)step();
        expect(impacts).toHaveLength(1);
        expect(fires).toHaveLength(1);
        expect(projectiles).toHaveLength(1);
        expect(fires[0].exactWeapon).toBe(true);
        expect(projectiles[0]).toMatchObject({
            exactWeapon:true,exactTarget:true,raw:rawDamage,
            baseMultiplier:1,baseBonus:0,veteranDamageMultiplier:1,
        });
        const orderTick=findOwnedTargetOrderTick(records,{
            playerId:blue.playerListIndex,minimumTick:orderAt,actorId:shooter.id,targetId:center.id,
            selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Attack,
        });
        expect(orderTick).toBeDefined();
        expect(orderTick!).toBeLessThanOrEqual(fires[0].tick);
        expect(fires[0].tick).toBeLessThanOrEqual(impacts[0].tick);
        const impact=impacts[0], after=sampleTargets();
        expect(impact.exactWarhead).toBe(true);
        expect(impact.zone).toBe(ZoneType.Ground);
        expect(impact.cell).toEqual(cells[0]);
        expect(impact.position).toEqual(before[0].position);
        expect(impact.victims.map((v:any)=>delta(v.position,impact.position))).toEqual([0,256,512]);
        expect(after.map(o=>o.position)).toEqual(before.map(o=>o.position));
        expect(after.map(o=>o.id)).toEqual(before.map(o=>o.id));
        expect(hits.map(h=>h.kind).sort()).toEqual(spread?["center","edge"]:["center"]);
        for(const hit of hits) {
            const i=kinds.indexOf(hit.kind);
            expect(hit.tick).toBe(impact.tick);
            expect(hit.targetId).toBe(before[i].id);
            expect(hit.hpBefore).toBe(before[i].hp);
            expect(hit.hpAfter).toBe(after[i].hp);
            expect(hit.position).toEqual(impact.victims[i].position);
            expect(hit.hpLost).toBe(hit.appliedDamage);
        }
        const losses=after.map((v,i)=>before[i].hp-v.hp);
        return {
            losses,before,after,fires,projectiles,impact,hits,orderTick,
            hash:game.getHash(),tick:game.currentTick,
            wires:records.map(r=>({...r,data:Array.from(r.data)})),
        };
    }finally{turns?.dispose();game.dispose();}
}

test("ordinary YR source-backed neutral 100% armor control: exact direct, one-cell edge and off-edge",()=>{
    const r=scenario(100,1);
    expect(r.losses).toEqual([11,5,0]);
});
test("ordinary direct-only 75% armor control: zero spread cannot damage adjacent or outside tanks",()=>{
    const r=scenario(75,0);
    expect(r.losses).toEqual([8,0,0]);
});
test("ordinary positive YR one-cell blast attenuates integer raw damage before 75% armor",()=>{
    const first=scenario(75,1),again=scenario(75,1);
    // Real projectile/event, actual geometry, ordinary Attack wire and
    // neutral modifier checks must all pass before this corrected edge.
    expect(again).toEqual(first);
    expect(first.losses[0]).toBe(8);
    expect(first.losses[2]).toBe(0);
    const edge=first.hits.find(h=>h.kind==="edge")!;
    expect(edge.hpLost).toBe(first.losses[1]);
    // At exact spread edge native falloff truncates 11*0.5 to 5 then
    // 75% armor truncates to 3. Exact public98b baseline was 4.
    expect(first.losses[1]).toBe(3);
});

const excluded: [string,ScenarioOptions][] = [
    ["unmarked direct GameFactory", {profile:null}],
    ["selected RA2", {profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}}],
    ["selected MO / Ares", {profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}}],
    ["named YR mod", {profile:{...selectedYr,activeMod:"authored-mod"}}],
    ["inconsistent engine selection", {profile:{...selectedYr,activeEngine:EngineType.RedAlert2}}],
    ["NPatch alternate edition", {npatch:"extended-169"}],
    ["Phobos alternate edition", {phobos:"0.4.0.2"}],
    ["nonlegacy engineer profile", {engineer:"ares-authored"}],
];
for(const [label,options] of excluded)test("same actual ordinary blast retains legacy damage for "+label,()=>{
    const r=scenario(75,1,{...options,expectedPolicy:"legacy"});
    expect(r.losses).toEqual([8,4,0]);
});
test("selected YR with a genuinely preplaced Veteran STRONGER victim retains existing modifiers and integer order",()=>{
    const r=scenario(75,1,{victimRank:true});
    expect(r.losses).toEqual([4,2,0]);
});
test("selected YR holds authored nonneutral country armor and cap boundaries without implementing those policies",()=>{
    expect(scenario(75,1,{houseArmor:"2"}).losses).toEqual([8,4,0]);
    expect(scenario(75,1,{maxDamage:"3"}).losses).toEqual([8,4,0]);
});

test("selected YR authored effect-gate warhead keeps the existing actual body splash order",()=>{
    expect(scenario(75,1,{effectful:true}).losses).toEqual([8,4,0]);
});
