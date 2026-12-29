import {expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {BuildStatus} from "@/game/gameobject/Building";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";

type Options={raw?:string; bonus:number; passThrough:boolean; lethalHost?:boolean; ordinaryHost?:boolean; trainableEnemy?:boolean; temporal?:boolean};

/** Ordinary paid building/infantry tickets on an authored map. A real enemy
 * Attack uses the explicitly authored generic Ares UC.PassThrough route.
 * This is not a claim that unmodified retail reactors have pass-through. */
function scenario(options:Options){
    const hostName=options.ordinaryHost?"SHELTER":"YAPOWR";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=12
Power=1000
[BuildingTypes]
1=SHOP
2=${hostName}
[SHOP]
BuildCat=Tech
Strength=200
Cost=100
TechLevel=1
Owner=Indigo,Ochre
Factory=InfantryType
GDIBarracks=yes
Adjacent=5
BaseNormal=yes
[${hostName}]
BuildCat=Power
Strength=750
Cost=200
Armor=steel
Owner=Indigo,Ochre
TechLevel=1
Adjacent=5
BaseNormal=yes
Power=150
Sight=8
${options.ordinaryHost?"CanBeOccupied=yes\nMaxNumberOccupants=5":""}
UC.PassThrough=${options.passThrough?100:0}%
UC.FatalRate=100%
${options.raw===undefined?"":"ExtraPower="+options.raw}
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=100
Cost=75
Speed=7
ROT=8
Sight=6
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=SHOP
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
IsSelectableCombatant=yes
Occupier=${options.ordinaryHost?"yes":"no"}
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=200
Armor=steel
ROT=15
Turret=yes
Sight=12
Primary=TestShot
Trainable=${options.trainableEnemy?"yes":"no"}
${options.trainableEnemy?"Cost=500":""}
CanPassiveAquire=no
CanRetaliate=no
[TestShot]
Damage=${options.lethalHost?1000:60}
ROF=${options.temporal?600:60}
Range=10
Speed=100
Projectile=TestInstant
Warhead=TestWH
${options.temporal?"":"FireOnce=yes"}
[TestWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
${options.temporal?"Temporal=yes":""}
[TestInstant]
Inviso=yes
AG=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%
Buildable=yes`));
    const gfx=art.clone().mergeWith(new IniFile(`[SHOP]\nFoundation=3x2\n[${hostName}]\nFoundation=1x1\n[SCOUT]\n`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored paid battery casualty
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
1=26026
[Structures]
0=Blue,DEPOT,256,23,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,30,22,0,Guard,None,0,0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",gfx);
    const amber=game.getPlayerByName("Amber");
    const amberFactory=new ActionFactory(),amberQueue=new ActionQueue();
    new ActionFactoryReg().register(amberFactory,game,amber.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,amberQueue,undefined,{recordActions(){}});amberTurns.init();
    const enemyActions=new ActionsApi(game as any,amberFactory,amberQueue,amber);
    const shooter=game.world.getAllObjects().find((o:any)=>o.name==="VAN"&&o.owner===amber) as any;
    const construction=local.production.getQueue(QueueType.Structures),infantry=local.production.getQueue(QueueType.Infantry);
    const worker=game.getConstructionWorker(local);
    const get=(name:string)=>local.getOwnedObjects(true).find((o:any)=>o.name===name) as any;
    const units=()=>local.getOwnedObjects(true).filter((o:any)=>o.name==="SCOUT") as any[];
    const power=()=>local.powerTrait.debugGetState().power;
    const hostPower=()=> (local.powerTrait as any).powerByObject.get(get(hostName));
    const roster=()=>get(hostName)?.garrisonTrait?.getOccupantsInEntryOrder().map((u:any)=>u.id)??[];
    let host:any;
    const paid:any[]=[],powerEvents:any[]=[],deaths:any[]=[],shots:any[]=[],hashes:number[]=[],killProofs:any[]=[];
    let lastFiringWeapon:any;
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===local&&e.target.name==="SCOUT")paid.push({id:e.target.id,price:e.target.purchaseValue,tick:game.currentTick});});
    game.events.subscribe(EventType.PowerChange,(e:any)=>{if(e.target===local)powerEvents.push({power:e.power,roster:roster(),tick:game.currentTick});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter){shots.push(game.currentTick);lastFiringWeapon=e.weapon;}});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(e.target.name==="SCOUT"&&e.target.owner===local)deaths.push({id:e.target.id,tick:game.currentTick,attributed:e.attackerInfo?.obj===shooter,
            roster:roster(),power:power(),hostPower:hostPower(),hostHp:host?.healthTrait.getHitPoints()});
        if(options.trainableEnemy&&e.target.owner===local&&(e.target.name==="SCOUT"||e.target===host)){
            const weapon=e.attackerInfo?.weapon;
            killProofs.push({id:e.target.id,tick:game.currentTick,enemySource:e.attackerInfo?.obj===shooter,
                enemyHouse:e.attackerInfo?.player===amber,ownVictim:e.target.owner===local,
                concreteFiredWeapon:!!lastFiringWeapon&&weapon===lastFiringWeapon&&weapon===shooter.primaryWeapon,
                weaponName:weapon?.rules?.name,concreteWarhead:!!weapon?.warhead&&weapon.warhead===lastFiringWeapon?.warhead,
                veteran:shooter.veteranTrait?.captureState()});
        }
    });
    const step=(enemy=false)=>{
        const manager=enemy?amberTurns:turns;
        manager.doGameTurn(game.currentTick*manager.getTurnMillis());hashes.push(game.getHash());
    };
    const until=(condition:()=>boolean,max=1200)=>{
        for(let i=0;i<max&&!condition();i++)step();
        if(!condition())throw Error(`Authored casualty condition timeout at tick ${game.currentTick}: ${JSON.stringify({power:power(),hostPower:hostPower(),roster:roster(),paid,deaths,shots,bank:local.credits})}`);
    };
    const build=(name:string,x:number,y:number)=>{
        actions.queueForProduction(QueueType.Structures,ObjectType.Building,name,1);step();
        expect(construction.currentSize).toBe(1);until(()=>construction.status===QueueStatus.Ready);
        const tile=game.map.tiles.getByMapCoords(x,y)!;
        expect(worker.canPlaceAt(name,tile,{normalizedTile:true,paidPlacement:true})).toBe(true);
        actions.placeBuilding(name,x,y);step();expect(construction.currentSize).toBe(0);
        const built=get(name);expect(built?.tile.rx).toBe(x);expect(built?.tile.ry).toBe(y);return built;
    };
    try{
        expect(shooter).toBeTruthy();
        const shop=build("SHOP",24,22);
        host=build(hostName,27,22);
        until(()=>shop.buildStatus===BuildStatus.Ready&&host.buildStatus===BuildStatus.Ready);
        expect(host.rules.occupantsPowerBonus).toBe(options.bonus);
        expect(host.isSpawned&&!host.isDestroyed).toBe(true);expect(host.garrisonTrait.isTemporarilyOccupied()).toBe(false);
        const basePower=power();expect(hostPower()).toBe(150);
        expect(basePower).toBe(1150);
        for(let i=0;i<2;i++){
            actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
            until(()=>paid.length===i+1);
            const actor=units().find(u=>u.id===paid[i].id)!;
            until(()=>actor.isSpawned&&shop.factoryTrait.status===FactoryStatus.Idle&&actor.unitOrderTrait.isIdle());
            expect(actor.healthTrait.getHitPoints()).toBe(100);expect(actor.owner).toBe(local);expect(actor.rules.occupier).toBe(Boolean(options.ordinaryHost));
            expect(host.garrisonTrait.canAcceptOccupant(actor,game)).toBe(true);
            actions.orderUnits([actor.id],OrderType.Occupy,host.id);
            until(()=>roster().length===i+1);
            expect(roster()).toEqual(paid.map(p=>p.id));expect(actor.isSpawned).toBe(false);expect(actor.isDestroyed).toBe(false);
            expect(hostPower()).toBe(150+(i+1)*options.bonus);expect(power()).toBe(basePower+(i+1)*options.bonus);
        }
        expect(paid.map(p=>p.price)).toEqual([75,75]);expect(local.getUnitsBuilt(ObjectType.Infantry)).toBe(2);
        expect(local.credits).toBe(1000-100-200-150);expect(infantry.currentSize).toBe(0);
        expect(host.healthTrait.getHitPoints()).toBe(750);
        const beforeEvents=powerEvents.length;
        const attack=()=>{enemyActions.orderUnits([shooter.id],OrderType.Attack,host.id);step(true);};
        const stop=()=>{enemyActions.orderUnits([shooter.id],OrderType.Stop);step(true);};
        const evacuate=()=>{actions.orderUnits([host.id],OrderType.DeploySelected);step();};
        return {game,host,local,shooter,paid,units,roster,power,hostPower,basePower,powerEvents,beforeEvents,deaths,shots,hashes,killProofs,attack,stop,evacuate,until,step,
            dispose(){turns.dispose();amberTurns.dispose();game.dispose();}};
    }catch(error){turns.dispose();amberTurns.dispose();game.dispose();throw error;}
}

function deathCycle(raw:string|undefined,bonus:number,ordinaryHost=false){
    const s=scenario({raw,bonus,passThrough:true,ordinaryHost});
    try{
        for(let i=0;i<2;i++){
            s.attack();s.until(()=>s.deaths.length===i+1);
            const death=s.deaths[i];
            expect(death.attributed).toBe(true);expect(s.paid.map(p=>p.id)).toContain(death.id);
            expect(s.roster()).toHaveLength(1-i);expect(s.roster()).not.toContain(death.id);
            expect(s.units().some(u=>u.id===death.id)).toBe(false);
            expect(s.host.isSpawned&&!s.host.isDestroyed).toBe(true);expect(s.host.owner).toBe(s.local);expect(s.host.healthTrait.getHitPoints()).toBe(750);
            expect(death).toMatchObject({roster:s.roster(),power:s.basePower+(1-i)*bonus,hostPower:150+(1-i)*bonus,hostHp:750});
            expect(s.power()).toBe(s.basePower+(1-i)*bonus);expect(s.hostPower()).toBe(150+(1-i)*bonus);
            s.stop();for(let j=0;j<70;j++)s.step();
            expect(s.deaths).toHaveLength(i+1);expect(s.power()).toBe(s.basePower+(1-i)*bonus);
        }
        expect(s.shots).toHaveLength(2);
        expect(s.powerEvents.slice(s.beforeEvents).map(e=>[e.power,e.roster.length])).toEqual(bonus?[[s.basePower+bonus,1],[s.basePower,0]]:[]);
        return {hashes:s.hashes,powerEvents:s.powerEvents,deaths:s.deaths,shots:s.shots};
    }finally{s.dispose();}
}

test("authored normal enemy pass-through destroys paid battery occupants without leaving stale default +100 power",()=>{
    const first=deathCycle(undefined,100);expect(deathCycle(undefined,100)).toEqual(first);
},60_000);

function trace(value:unknown){return createHash("sha256").update(JSON.stringify(value)).digest("hex");}
function projection(s:ReturnType<typeof scenario>){return {hashes:s.hashes,powerEvents:s.powerEvents,deaths:s.deaths,shots:s.shots};}

test("unchanged healthy ordinary battery evacuation removes both paid contributions",()=>{
    const s=scenario({bonus:100,passThrough:true});
    try{
        s.evacuate();s.until(()=>s.roster().length===0&&s.units().every(u=>u.isSpawned&&u.unitOrderTrait.isIdle()));
        expect(s.units().map(u=>u.id).sort((a,b)=>a-b)).toEqual(s.paid.map(p=>p.id));
        expect(s.units().every(u=>u.healthTrait.getHitPoints()===100&&!u.isDestroyed)).toBe(true);
        expect(s.hostPower()).toBe(150);expect(s.power()).toBe(s.basePower);expect(s.deaths).toEqual([]);
        expect(s.powerEvents.slice(s.beforeEvents).map(e=>[e.power,e.roster.length])).toEqual([[s.basePower,0]]);
        expect(trace(projection(s))).toBe("d6e148a1e17467a586806590211e93d63e26a59ef205ba667c2060b83112b68f");
    }finally{s.dispose();}
},60_000);

test("unchanged generic paid nonbattery occupant casualty has no new power update",()=>{
    expect(trace(deathCycle(undefined,0,true))).toBe("458fe4f6bfb9c32f1f7387207b9564f23c045d21ff9d8c2d779431ea1372b781");
},60_000);

test("ordinary host damage without pass-through scales base power and preserves both occupant bonuses",()=>{
    const s=scenario({bonus:100,passThrough:false});
    try{
        s.attack();s.until(()=>s.host.healthTrait.getHitPoints()<750);
        expect(s.host.healthTrait.getHitPoints()).toBe(690);expect(s.roster()).toEqual(s.paid.map(p=>p.id));
        expect(s.deaths).toEqual([]);expect(s.hostPower()).toBe(338);expect(s.power()).toBe(1338);
        s.stop();for(let i=0;i<70;i++)s.step();
        expect(s.hostPower()).toBe(338);expect(s.power()).toBe(1338);expect(s.shots).toHaveLength(1);
        // This separate world-health correction intentionally changes the
        // formerly stale ordinary host-damage control, not the occupant count.
        expect(s.powerEvents.slice(s.beforeEvents).map(e=>[e.power,e.roster.length])).toEqual([[1338,2]]);
        expect(trace(projection(s))).toBe("4c17457c9c711d6f97fdf8b7f1eafa24c798b6e294837ae946941298afa7dad1");
    }finally{s.dispose();}
},60_000);

test("unchanged lethal ordinary host damage removes the reactor's contribution once",()=>{
    const s=scenario({bonus:100,passThrough:false,lethalHost:true});
    try{
        s.attack();s.until(()=>s.host.isDestroyed&&!s.host.isSpawned);
        expect(s.hostPower()).toBeUndefined();expect(s.power()).toBe(1000);
        expect(s.local.getOwnedObjects(true).includes(s.host)).toBe(false);
        const events=s.powerEvents.slice(s.beforeEvents);
        // Retain existing two host-destruction notifications, with no extra
        // casualty refresh or double subtraction from the house ledger.
        expect(events.map(e=>[e.power,e.roster])).toEqual([[1000,[]],[1000,[]]]);
        s.stop();for(let i=0;i<70;i++)s.step();expect(s.power()).toBe(1000);expect(s.shots).toHaveLength(1);
        expect(trace(projection(s))).toBe("1cb2c5ed780744e652f5bfe00776558474614adcebdb57219355f71e883113a7");
    }finally{s.dispose();}
},60_000);

test("authored +50 reactor removes each real paid fatal casualty contribution exactly once",()=>{
    const first=deathCycle("50",50);expect(deathCycle("50",50)).toEqual(first);
},60_000);


/** The kill hook must receive the same concrete fired Weapon object, not
 * its rules declaration, even on the separately resolved UC occupant hit. */
function trainableCasualty(ordinaryHost:boolean){
    const bonus=ordinaryHost?0:50;
    const s=scenario({raw:ordinaryHost?undefined:"50",bonus,passThrough:true,ordinaryHost,trainableEnemy:true});
    try{
        expect(s.shooter.rules.trainable).toBe(true);expect(s.shooter.veteranTrait.captureState()).toEqual({level:0,xp:0});
        for(let i=0;i<2;i++){
            s.attack();s.until(()=>s.deaths.length===i+1);
            expect(s.killProofs).toHaveLength(i+1);
            expect(s.killProofs[i]).toMatchObject({id:s.deaths[i].id,enemySource:true,enemyHouse:true,ownVictim:true,
                concreteFiredWeapon:true,weaponName:"TestShot",concreteWarhead:true,veteran:{level:0,xp:75*(i+1)}});
            expect(s.host.healthTrait.getHitPoints()).toBe(750);expect(s.host.isDestroyed).toBe(false);
            expect(s.roster()).toHaveLength(1-i);expect(s.power()).toBe(s.basePower+(1-i)*bonus);
            expect(s.units().some(u=>u.id===s.deaths[i].id)).toBe(false);
            s.stop();for(let j=0;j<70;j++)s.step();
            expect(s.killProofs).toHaveLength(i+1);expect(s.shooter.veteranTrait.captureState()).toEqual({level:0,xp:75*(i+1)});
        }
        expect(s.shots).toHaveLength(2);expect(s.local.getUnitsBuilt(ObjectType.Infantry)).toBe(2);
        return {state:projection(s),killProofs:s.killProofs};
    }finally{s.dispose();}
}

test("trainable enemy's two ordinary Ares UC hits award paid battery casualties to the actual fired Weapon",()=>{
    const a=trainableCasualty(false);expect(trainableCasualty(false)).toEqual(a);
},60_000);

test("trainable enemy's ordinary Ares UC hits award nonbattery occupants to the actual fired Weapon",()=>{
    const a=trainableCasualty(true);expect(trainableCasualty(true)).toEqual(a);
},60_000);

test("ordinary lethal direct host attack without pass-through preserves concrete weapon and correct ordinary XP",()=>{
    const s=scenario({bonus:100,passThrough:false,lethalHost:true,trainableEnemy:true});
    try{
        s.evacuate();s.until(()=>s.roster().length===0&&s.units().every(u=>u.isSpawned&&u.unitOrderTrait.isIdle()));
        expect(s.shooter.veteranTrait.captureState()).toEqual({level:0,xp:0});
        s.attack();s.until(()=>s.host.isDestroyed&&!s.host.isSpawned);
        expect(s.killProofs).toHaveLength(1);
        expect(s.killProofs[0]).toMatchObject({id:s.host.id,enemySource:true,enemyHouse:true,ownVictim:true,
            concreteFiredWeapon:true,weaponName:"TestShot",concreteWarhead:true,veteran:{level:0,xp:200}});
        expect(s.deaths).toEqual([]);expect(s.units()).toHaveLength(2);expect(s.power()).toBe(1000);
        s.stop();for(let i=0;i<70;i++)s.step();expect(s.killProofs).toHaveLength(1);expect(s.shooter.veteranTrait.captureState()).toEqual({level:0,xp:200});
        expect(trace({state:projection(s),killProofs:s.killProofs})).toBe("c996bc7fe5a2a2663980dcd43b56c66d6c3c3d221494a0f3013ccfe3fb4fe2cd");
    }finally{s.dispose();}
},60_000);

function warpBattery(raw:string|undefined,bonus:number){
    const s=scenario({raw,bonus,passThrough:false,temporal:true});
    try {
        expect(s.shooter.primaryWeapon.warhead.rules.temporal).toBe(true);
        s.attack();s.until(()=>s.host.warpedOutTrait.isActive());
        const warped={power:s.power(),nominal:s.hostPower()??null,roster:s.roster()};
        // The normal action validator refuses an evacuation issued to an
        // actively warped host; the paid members remain intact in limbo.
        s.evacuate();for(let i=0;i<2;i++)s.step();
        expect(s.host.warpedOutTrait.isActive()).toBe(true);
        expect(s.roster()).toEqual(s.paid.map(p=>p.id));
        expect(s.units().every(u=>!u.isSpawned&&!u.isDestroyed)).toBe(true);
        s.stop();s.until(()=>!s.host.warpedOutTrait.isActive());
        const released={power:s.power(),nominal:s.hostPower(),roster:s.roster()};
        s.evacuate();s.until(()=>s.roster().length===0&&s.units().every(u=>u.isSpawned&&u.unitOrderTrait.isIdle()));
        expect(s.units().map(u=>u.id).sort((a,b)=>a-b)).toEqual(s.paid.map(p=>p.id));
        expect(s.units().every(u=>u.healthTrait.getHitPoints()===100&&!u.isDestroyed)).toBe(true);
        expect(s.host.healthTrait.getHitPoints()).toBe(750);
        expect(s.hostPower()).toBe(150);expect(s.power()).toBe(s.basePower);
        const events=s.powerEvents.slice(s.beforeEvents).map(e=>[e.power,e.roster.length]);
        expect(warped).toEqual({power:1000,nominal:null,roster:s.paid.map(p=>p.id)});
        expect(released).toEqual({power:1150+2*bonus,nominal:150+2*bonus,roster:s.paid.map(p=>p.id)});
        expect(events).toEqual([[1000,2],[1150+2*bonus,2],[1150,0]]);
        return {warped,released,events,hashes:s.hashes};
    } finally{s.dispose();}
}
test("paid stock battery remains occupied while normally warped, restores +100 contributions, then ordinary evacuation removes them",()=>{
    const r=warpBattery(undefined,100);expect(warpBattery(undefined,100)).toEqual(r);
},60_000);
test("paid authored +50 battery follows the same warp, release and ordinary evacuation ledger lifecycle",()=>{
    const r=warpBattery("50",50);expect(warpBattery("50",50)).toEqual(r);
},60_000);
