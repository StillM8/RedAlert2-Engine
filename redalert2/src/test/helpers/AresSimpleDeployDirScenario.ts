import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { art, rules, solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export type SimpleDeployDirCase = "omitted" | "direction-no-animation" |
    "direction-empty-animation" | "direction-animation" | "direction-land-control" |
    "phobos-selected" | "npatch-selected";

/** A stationary, map-authored ordinary ground vehicle. DeploySelected enters
 * the actual solo order queue; no direction, task, deploy or clock injection.
 * A DeployingAnim declaration is not a claim that a renderer played it. */
function startScenario(mode: SimpleDeployDirCase | "direction-convert-control") {
    const converting = mode === "direction-convert-control";
    const direction = mode === "omitted" ? "" : "DeployDir=0";
    const animation = mode === "direction-animation" ? "DeployingAnim=PHASEART" :
        mode === "direction-empty-animation" ? "DeployingAnim=" : "";
    const config = rules.clone().mergeWith(new IniFile(`[VehicleTypes]
1=TURNPROBE
${converting?"2=TURNALT":""}
[TURNPROBE]
Strength=200
Armor=steel
Cost=120
TechLevel=-1
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=5
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
IsSimpleDeployer=yes
DeployToLand=${mode === "direction-land-control" ? "yes" : "no"}
${direction}
${animation}
${converting?`Convert.Deploy=TURNALT
DeployFire=yes
DeployFireWeapon=1
Primary=ProbeBase
Secondary=DeployProbe
[TURNALT]
Strength=200
Armor=steel
Cost=120
TechLevel=-1
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=5
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[ProbeBase]
Damage=1
Range=1
ROF=60
Speed=100
Projectile=ProbeFlash
Warhead=DAMAGE
[DeployProbe]
Damage=1
Range=1
ROF=60
Projectile=ProbeFlash
Warhead=DAMAGE
Speed=100
AreaFire=yes
FireOnce=yes
Ammo=0
[ProbeFlash]
Inviso=yes
AG=yes`:""}
[Animations]
0=PHASEART
[Clear]
Track=100%
Foot=100%`));
    const graphics = art.clone().mergeWith(new IniFile("[TURNPROBE]\nVoxel=yes\n[PHASEART]\nStart=0\nEnd=5\nRate=60"+(converting?"\n[TURNALT]\nVoxel=yes":"")));
    const map = new MapFile().fromString(`[Basic]
Name=Authored Ares simple deployment direction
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,TURNPROBE,256,22,22,64,Guard,None,0,0,0,0,0,0`);
    return startAuthoredNpatchSkirmish(config, map, mode==="npatch-selected" ? "extended-169" : "none", graphics, false,
        mode==="phobos-selected" ? "0.4.0.2" : "none");
}

export function runAresSimpleDeployDir(mode: SimpleDeployDirCase) {
    const { game, local, actions, turns } = startScenario(mode);
    try {
        const unit = local.getOwnedObjects(true).find(o => o.name === "TURNPROBE") as any;
        if (!unit || !unit.deployerTrait || !unit.isVehicle() || unit.transportTrait || unit.rules.deploysInto) {
            throw Error("Ordinary vehicle fixture mismatch");
        }
        const step = () => turns.doGameTurn(game.currentTick * turns.getTurnMillis());
        const events: Array<{id: number; tick: number; type: string; facing: number}> = [];
        const denials: number[] = [];
        game.events.subscribe(EventType.UnitDeployUndeploy, (e: any) => {
            if (e.unit !== unit) return;
            events.push({id: e.unit.id, tick: game.currentTick, type: e.deployType, facing: unit.direction});
        });
        game.events.subscribe(EventType.DeployNotAllowed, (e: any) => {
            if (e.target === unit) denials.push(game.currentTick);
        });
        for (let i=0; i<5; i++) step();
        const row = () => ({id: unit.id, owner: unit.owner.name, tile: [unit.tile.rx,unit.tile.ry],
            health: unit.healthTrait.getHitPoints(), direction: unit.direction,
            spawned: unit.isSpawned, deployed: unit.deployerTrait.isDeployed()});
        const before = row();
        if (before.direction === 0 || !Number.isFinite(before.direction) || before.deployed || !before.spawned)
            throw Error("Authored starting facing/deployment was not established");
        const deploy = (expected: number) => {
            actions.orderUnits([unit.id], OrderType.DeploySelected);
            for (let i=0; i<100 && events.length<expected; i++) step();
            if (events.length !== expected) throw Error("Real DeploySelected event timeout");
            for (let i=0; i<5; i++) step();
            return row();
        };
        const deployed=deploy(1), undeployed=deploy(2);
        return {before,deployed,undeployed,events,denials};
    } finally {
        turns.dispose(); game.dispose();
    }
}

/** This control deliberately has a real Convert.Deploy target and deploy-fire
 * path. The same ordinary DeploySelected event is observed before conversion,
 * then the engine itself creates the alternate type. No direct conversion,
 * targeting, direction or state mutation is performed. */
export function runAresSimpleDeployDirConversion() {
    const {game,local,actions,turns}=startScenario("direction-convert-control");
    try {
        const unit=local.getOwnedObjects(true).find(o=>o.name==="TURNPROBE") as any;
        if (!unit?.deployerTrait || !unit.aresConvertTrait || !unit.isVehicle() ||
            unit.rules.aresAntaresType?.convert?.deploy!=="TURNALT" ||
            !unit.armedTrait?.getDeployFireWeapon()?.rules.areaFire)
            throw Error("Real Ares conversion setup mismatch");
        const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        const events: Array<{id:number; type:string; direction:number; tick:number}>=[];
        const denials: number[]=[];
        game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{
            if(e.unit===unit)events.push({id:e.unit.id,type:e.deployType,direction:e.unit.direction,tick:game.currentTick});
        });
        game.events.subscribe(EventType.DeployNotAllowed,(e:any)=>{
            if(e.target===unit)denials.push(game.currentTick);
        });
        for(let i=0;i<5;i++)step();
        const before={id:unit.id,direction:unit.direction,owner:unit.owner.name,
            tile:[unit.tile.rx,unit.tile.ry],hp:unit.healthTrait.getHitPoints(),purchaseValue:unit.purchaseValue};
        if(!Number.isFinite(before.direction)||before.direction===0||unit.deployerTrait.isDeployed()||!unit.isSpawned)
            throw Error("Conversion starting facing/deployment mismatch");
        actions.orderUnits([unit.id],OrderType.DeploySelected);
        for(let i=0;i<150&&!unit.replacedBy;i++)step();
        const form=unit.replacedBy;
        if(!form||form.name!=="TURNALT"||!form.isSpawned||form.isDisposed||form.isDestroyed||
            !local.getOwnedObjects(true).includes(form)||local.getOwnedObjects(true).includes(unit))
            throw Error("Real Ares conversion did not complete");
        return {before,events,denials,formerDisposed:unit.isDisposed,
            after:{id:form.id,name:form.name,direction:form.direction,owner:form.owner.name,
                tile:[form.tile.rx,form.tile.ry],hp:form.healthTrait.getHitPoints(),purchaseValue:form.purchaseValue}};
    } finally {turns.dispose();game.dispose();}
}

// Direct canonical strict same-content snapshot restore only; no save/replay
// admission claim. The target world genuinely remains undeployed at the
// deployed frontier. No test direction, trait, task or clock injection.
export function runAresSimpleDeployDirCheckpoint(mode: "direction-no-animation" | "direction-empty-animation") {
    const a=startScenario(mode), b=startScenario(mode);
    try {
        const bind=(s:ReturnType<typeof startScenario>)=>{
            const unit=s.local.getOwnedObjects(true).find(o=>o.name==="TURNPROBE") as any;
            if(!unit?.deployerTrait || !unit.isVehicle() || !unit.isSpawned) throw Error("Checkpoint actor missing");
            const events:Array<{id:number;tick:number;type:string;direction:number}>=[];
            const denials:number[]=[];
            s.game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{
                if(e.unit===unit)events.push({id:unit.id,tick:s.game.currentTick,type:e.deployType,direction:unit.direction});
            });
            s.game.events.subscribe(EventType.DeployNotAllowed,(e:any)=>{if(e.target===unit)denials.push(s.game.currentTick);});
            const row=()=>{
                if(s.game.world.getObjectById(unit.id)!==unit || !s.local.getOwnedObjects(true).includes(unit))
                    throw Error("Checkpoint live actor identity changed");
                return {id:unit.id,type:unit.name,owner:unit.owner.name,tile:[unit.tile.rx,unit.tile.ry],
                    health:unit.healthTrait.getHitPoints(),direction:unit.direction,deployed:unit.deployerTrait.isDeployed(),
                    spawned:unit.isSpawned,tick:s.game.currentTick,hash:s.game.getHash()};
            };
            const capture=()=>JSON.stringify({world:captureWorldState(s.game),extension:captureExtensionState(s.game)});
            const restore=(wire:string)=>{
                const snapshot=JSON.parse(wire);
                restoreWorldState(s.game,snapshot.world,{strict:true,createObject:(type,name)=>s.game.createObject(type,name),
                    spawnObject:(obj,tile)=>s.game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>s.game.restoreUnspawnedObject(obj)});
                restoreExtensionState(s.game,snapshot.extension,{strict:true,superWeaponWorld:s.game});
            };
            return {...s,unit,events,denials,row,capture,restore,
                step:()=>s.turns.doGameTurn(s.game.currentTick*s.turns.getTurnMillis()),
                deploy:()=>s.actions.orderUnits([unit.id],OrderType.DeploySelected)};
        };
        const live=bind(a),cold=bind(b);
        const step=()=>{live.step();cold.step();};
        const check=(condition:unknown,message:string)=>{if(!condition)throw Error(message);};
        const same=(x:unknown,y:unknown,message:string)=>check(JSON.stringify(x)===JSON.stringify(y),message);
        const capturePair=()=>{const wire=live.capture();same(cold.capture(),wire,"Unnormalized world/extension mismatch");return wire;};
        const verifyWire=(wire:string,id:number,deployed:boolean)=>{
            const snapshot=JSON.parse(wire), objects=snapshot.world.objects.filter((o:any)=>o.id===id);
            check(objects.length===1,"Checkpoint serialized actor missing or duplicated");
            check(objects[0].core.direction===270,"Checkpoint serialized direction mismatch");
            const traits=objects[0].traits.filter((t:any)=>t.key==="DeployerTrait");
            check(traits.length===1&&traits[0].state.version===1&&traits[0].state.deployed===deployed,"Checkpoint serialized deployer mismatch");
        };
        for(let i=0;i<5;i++)step();
        const before=live.row();
        check(before.direction===270&&!before.deployed&&before.spawned,"Checkpoint starting state mismatch");
        same(cold.row(),before,"Independent checkpoint actor mismatch");
        const beforeWire=capturePair();verifyWire(beforeWire,before.id,false);
        cold.restore(beforeWire);capturePair();same(cold.row(),before,"Undeployed strict restore mismatch");
        live.deploy();
        for(let i=0;i<100&&live.events.length<1;i++)step();
        check(live.events.length===1&&cold.events.length===0,"Checkpoint real deploy event missing");
        for(let i=0;i<5;i++)step();
        const deployed=live.row(), displaced=cold.row();
        check(deployed.deployed&&deployed.direction===270&&!displaced.deployed&&displaced.direction===270&&
            deployed.tick===displaced.tick,"Checkpoint actual same-tick displacement mismatch");
        const deployedWire=live.capture();verifyWire(deployedWire,before.id,true);
        cold.restore(deployedWire);capturePair();same(cold.row(),deployed,"Deployed strict restore mismatch");
        cold.restore(deployedWire);capturePair();same(cold.row(),deployed,"Repeated strict restore mismatch");
        live.deploy();cold.deploy();
        for(let i=0;i<100&&live.events.length<2;i++){step();capturePair();same(cold.row(),live.row(),"Continuation actor mismatch");}
        check(live.events.length===2&&cold.events.length===1,"Checkpoint real continuation event mismatch");
        same(cold.events[0],live.events[1],"Checkpoint undeploy event mismatch");
        for(let i=0;i<20;i++){step();capturePair();same(cold.row(),live.row(),"Settled continuation actor mismatch");}
        const after=live.row(),afterWire=capturePair();verifyWire(afterWire,before.id,false);
        check(!after.deployed&&after.direction===270&&after.spawned&&after.id===before.id&&after.type===before.type&&
            after.owner===before.owner&&after.health===before.health,"Checkpoint undeployed identity mismatch");
        same(after.tile,before.tile,"Checkpoint tile changed");
        same(live.denials,[],"Live checkpoint deploy denial");same(cold.denials,[],"Restored checkpoint deploy denial");
        return {before,deployed,displaced,after,events:live.events,restoredEvents:cold.events,
            exactWholeSnapshots:true,strictRestoreCalls:3,settledComparisons:20};
    } finally {a.turns.dispose();a.game.dispose();b.turns.dispose();b.game.dispose();}
}
