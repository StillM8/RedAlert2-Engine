import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {preflightOrdinaryBuildingCrew} from "@/game/state/AresOrdinaryBuildingCrewPreflight";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";

export type CrewProfile="ordinary"|"npatch"|"phobos"|"mixed";
export type CrewType="technician"|"engineer";
export type CrewMode="yes"|"zero"|"omitted"|"malformed"|"list"|"missing"|"bad-id"|"non-infantry"|"override"|"dual"|"uncrewed"|"sale"|"capture"|"capture-sale"|"recapture";
export interface Options {type:CrewType;mode:CrewMode;profile?:CrewProfile;owner?:"Blue"|"Amber";large?:boolean;host?:"tunnel"|"fence-post"|"leave-rubble"|"advanced-rubble";omitCrewChance?:boolean;observeRubble?:boolean;}
const names=["BASIC","BLUETECH","AMBERTECH","BLUEENG","AMBERENG","OVERRIDE"] as const;
const max=[65,90,80,75,70,60];
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function build(options:Options) {
    const {type,mode,profile="ordinary",owner="Amber",large=false,host}=options;
    const np:NpatchEdition=profile==="npatch"||profile==="mixed"?"extended-169":"none";
    const ph:PhobosEdition=profile==="phobos"||profile==="mixed"?"0.4.0.2":"none";
    const cfg=rules.clone(),graphics=art.clone();
    const key=type==="technician"?"Crew.TechnicianChance":"Crew.EngineerChance";
    const chance=mode==="omitted"||options.omitCrewChance?"":mode==="list"?`${key}[]=100\n${key}[]=0`:key+"="+(mode==="zero"?"0":mode==="malformed"?"not-a-number":"100");
    const sideKey=type==="technician"?"Technician":"Engineer";
    const amberSide=mode==="missing"?"":sideKey+"="+(mode==="bad-id"?"MISSING":mode==="non-infantry"?"VAN":type==="technician"?"AMBERTECH":"AMBERENG");
    const blueSide=sideKey+"="+(type==="technician"?"BLUETECH":"BLUEENG");
    cfg.mergeWith(new IniFile(`[General]
AlliedCrew=BASIC
SovietCrew=BASIC
AlliedSurvivorDivisor=100
SovietSurvivorDivisor=100
RefundPercent=50%
[GDI]
Crew=BASIC
SurvivorDivisor=100
${blueSide}
[Nod]
Crew=BASIC
SurvivorDivisor=100
${amberSide}
${host==="tunnel"?"[TunnelTypes]\n0=CrewRoute\n[CrewRoute]\nPassengers=2\nMaxSize=2":""}
[BuildingTypes]
1=WATCHPOST
[WATCHPOST]
Owner=Indigo,Ochre
Armor=steel
Strength=100
Cost=800
Soylent=${large?400:100}
Capturable=${host==="tunnel"?"no":"yes"}
${host==="tunnel"?"Tunnel=CrewRoute\nSizeLimit=2":host==="fence-post"?"LaserFencePost=yes":host==="leave-rubble"?"LeaveRubble=yes":host==="advanced-rubble"?"LeaveRubble=no\nRubble.Destroyed.Remove=yes":""}
Crewed=${mode==="uncrewed"?"no":"yes"}
Unsellable=no
Returnable=no
TechLevel=-1
${chance}
${mode==="override"?"Survivor.Side1=OVERRIDE":""}
${mode==="dual"?(type==="technician"?"Crew.EngineerChance=100":"Crew.TechnicianChance=100"):""}
[InfantryTypes]
${names.map((n,i)=>(i+1)+"="+n).join("\n")}
${names.map((n,i)=>`[${n}]\nStrength=${max[i]}\n${n.endsWith("ENG")?"Engineer=yes\n":""}Armor=none\nSpeed=6\nOwner=Indigo,Ochre\nMovementZone=Infantry\nLocomotor={4A582744-9839-11d1-B709-00A024DDAFD1}`).join("\n")}
[VAN]
Strength=100
Turret=yes
Sight=16
ROT=15
Primary=BenchShot
CanPassiveAquire=no
CanRetaliate=no
[BenchShot]
Damage=200
ROF=600
Range=15
Speed=100
Projectile=BenchFlash
Warhead=DAMAGE
[BenchFlash]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile(`[WATCHPOST]\nFoundation=${large?"2x2":"1x1"}\n`+names.map(n=>`[${n}]`).join("\n")));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary building crew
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
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,28,22,0,None,0,0,1,Guard,0,0,0,0,0
2=${owner},WATCHPOST,100,23,21,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,22,21,1,Guard,0,None,0,0,0,0
${mode==="recapture"?"1=Amber,MECHANIC,256,25,21,1,Guard,0,None,0,0,0,0":""}`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,np,graphics,false,ph);
    if(game.rules.npatchEdition!==np||game.rules.phobosEdition!==ph)throw Error("Wrong authored crew profile");
    const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const remoteApi=new ActionsApi(game as any,factory,queue,amber);
    const station=game.world.getAllObjects().find(o=>o.name==="WATCHPOST")!;
    const engineer=blue.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
    const recapturer=amber.getOwnedObjects().find(o=>o.name==="MECHANIC");
    const gun=(owner==="Blue"||(mode==="capture"||mode==="capture-sale")?amber:blue).getOwnedObjects().find(o=>o.name==="VAN")!;
    let shots=0,sales=0,deaths=0,captures=0;
    const captureRows:{old:string;owner:string;id:number;tick:number}[]=[];
    const lethalRows:{tick:number;actor:number|null;target:number;hp:number;spawned:boolean;destroyed:boolean}[]=[],fireRows:{tick:number;actor:number;weapon:string;primary:boolean}[]=[],unspawnRows:{tick:number;id:number;spawned:boolean}[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===gun){shots++;if(options.observeRubble)fireRows.push({tick:game.currentTick,actor:gun.id,weapon:e.weapon.name,primary:e.weapon===gun.primaryWeapon});}});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===station){deaths++;if(options.observeRubble)lethalRows.push({tick:game.currentTick,actor:e.attackerInfo?.obj?.id??null,target:station.id,hp:station.healthTrait.getHitPoints(),spawned:station.isSpawned,destroyed:station.isDestroyed});}});
    if(options.observeRubble)game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject===station)unspawnRows.push({tick:game.currentTick,id:station.id,spawned:station.isSpawned});});
    game.events.subscribe(EventType.ObjectSell,(e:any)=>{if(e.target===station)sales++;});
    game.events.subscribe(EventType.BuildingCapture,(e:any)=>{if(e.target===station){captures++;captureRows.push({old:e.oldOwner?.name,owner:station.owner.name,id:station.id,tick:game.currentTick});}});
    const tick=(actor=turns)=>{if(!actor.doGameTurn(game.currentTick*actor.getTurnMillis()))throw Error("Ordinary crew turn refused");};
    const advance=(n:number,actor=turns)=>{for(let i=0;i<n;i++)tick(actor);};
    const until=(predicate:()=>boolean,what:string,actor=turns)=>{for(let i=0;i<240&&!predicate();i++)tick(actor);if(!predicate())throw Error(`Ordinary crew ${what} not reached`);};
    const capture=()=>{
        if(station.owner!==amber||!engineer?.isSpawned)throw Error("Wrong genuine capture setup");
        actions.orderUnits([engineer.id],OrderType.Capture,station.id);
        until(()=>station.owner===blue&&captures===1,"actual building capture");
        advance(12);
    };
    const recapture=()=>{
        if(mode!=="recapture"||station.owner!==blue||!recapturer?.isSpawned)throw Error("Wrong genuine recapture setup");
        remoteApi.orderUnits([recapturer.id],OrderType.Capture,station.id);
        until(()=>station.owner===amber&&captures===2,"actual second building capture",remote);
        advance(12,remote);
    };
    // Observe the real retained vanilla rubble shell; exercise the new crew
    // preflight only, never claim a generic full rubble restore.
    const rubbleState=()=>{
        const trait=station.aresOrdinaryBuildingCrewTrait,advanced=station.aresAdvancedRubbleTrait;
        const live={tick:game.currentTick,id:station.id,owner:station.owner.name,hp:station.healthTrait.getHitPoints(),
            leaveRubble:station.rules.leaveRubble===true,advancedRule:!!station.rules.aresUrbanCombat?.rubbleDestroyed,
            crewRegistered:!!trait&&station.traits.getAll().includes(trait),phase:trait?.captureState()??null,
            advancedRegistered:!!advanced&&station.traits.getAll().includes(advanced),
            spawned:station.isSpawned,destroyed:station.isDestroyed,disposed:station.isDisposed,
            world:game.world.hasObjectId(station.id),occupied:game.map.tileOccupation.getObjectsOnTile(station.tile).includes(station),
            ownerRoster:station.owner.getOwnedObjects(true).includes(station)};
        let snapshot:null|{spawned:boolean;coreSpawned:unknown;coreDestroyed:unknown;coreDisposed:unknown;crewRecordCount:number}=null;
        let snapshotError:string|null=null,crewPreflight:string|null=null;
        try{
            const saved=captureWorldState(game),row=saved.objects.find(o=>o.id===station.id)??saved.limboObjects.find(o=>o.id===station.id);
            if(row)snapshot={spawned:row.spawned,coreSpawned:row.core.isSpawned,coreDestroyed:row.core.isDestroyed,coreDisposed:row.core.isDisposed,
                crewRecordCount:row.traits.filter(t=>t.key==="ares-ordinary-building-crew").length};
            const resolve=(id:number)=>game.world.hasObjectId(id)?game.world.getObjectById(id):game.playerList.getAll().flatMap((player:any)=>player.getOwnedObjects(true)).find((o:any)=>o.id===id);
            try{preflightOrdinaryBuildingCrew(saved,game,resolve,true);crewPreflight="pass";}catch(error){crewPreflight=String(error);}
        }catch(error){snapshotError=String(error);}
        return {...live,snapshot,snapshotError,crewPreflight};
    };
    const finish=()=>{
        const rubbleBefore=options.observeRubble?rubbleState():undefined;
        const prngBefore=options.observeRubble?clone(game.prng.captureState()):undefined;
        const crewPhase=station.aresOrdinaryBuildingCrewTrait?.captureState()??null;
        const hostState={tunnel:!!station.tunnelTrait,fence:!!station.laserFenceTrait,ordinary:!!station.aresOrdinaryBuildingCrewTrait};
        const deathOwner=station.owner.name,beforeCrew=game.world.getAllObjects().filter(o=>(names as readonly string[]).includes(o.name)).length;
        if(beforeCrew!==0)throw Error("Unexpected before-death crew");
        const actor=deathOwner==="Blue"?remote:turns,api=deathOwner==="Blue"?remoteApi:actions;
        if(mode==="sale"||mode==="capture-sale"){
            const seller=deathOwner==="Blue"?turns:remote,sellerApi=deathOwner==="Blue"?actions:remoteApi;
            sellerApi.sellObject(station.id);until(()=>sales===1,"actual sale",seller);advance(12,seller);
        }else{
            api.orderUnits([gun.id],OrderType.Attack,station.id);until(()=>deaths===1,"actual lethal fire",actor);advance(12,actor);
        }
        const crew=game.world.getAllObjects().filter(o=>(names as readonly string[]).includes(o.name)&&o.isSpawned&&!o.isDestroyed)
            .map(o=>({type:o.name,owner:o.owner.name,owned:o.owner.getOwnedObjects().includes(o),hp:o.healthTrait.getHitPoints(),max:o.healthTrait.getMaxHitPoints()})).sort((a,b)=>a.type.localeCompare(b.type));
        return {deathOwner,crew,shots,sales,deaths,captures,captureRows,crewPhase,hostState,hash:game.getHash(),prng:game.prng.getHash(),
            ...(options.observeRubble?{rubbleProbe:{before:rubbleBefore!,after:rubbleState(),gun:gun.id,fireRows,lethalRows,unspawnRows,
                rawPrngBefore:prngBefore!,rawPrngAfter:clone(game.prng.captureState())}}:{})};
    };
    const snapshot=()=>clone({world:captureWorldState(game),extension:captureExtensionState(game)});
    const restore=(s:ReturnType<typeof snapshot>)=>{
        restoreWorldState(game,s.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
        restoreExtensionState(game,s.extension,{strict:true,superWeaponWorld:game});
    };
    const close=()=>{turns.dispose();remote.dispose();game.dispose();};
    try {
        advance(30);
        if(!station?.isSpawned||station.owner.name!==owner||!gun?.isSpawned)throw Error("Ordinary crew live setup refused");
        return {game,station,capture,recapture,finish,snapshot,restore,close};
    } catch(error){close();throw error;}
}
export function runOrdinaryBuildingCrew(options:Options) {
    const s=build(options);
    try{if(options.mode==="capture"||options.mode==="capture-sale"||options.mode==="recapture")s.capture();if(options.mode==="recapture")s.recapture();return s.finish();}finally{s.close();}
}

/** Two separate actual worlds reach the same settled capture-history frontier
 * by normal input. Bind strict world+extension to each independently, then
 * compare the actual ordinary post-restore destroy path. */
export function runBuildingCrewCheckpoint(type:CrewType) {
    const options:Options={type,mode:"capture",large:true};
    const key="ares-ordinary-building-crew";
    const a=build(options);
    let b:ReturnType<typeof build>;
    try{b=build(options);}catch(error){a.close();throw error;}
    const value=(s:ReturnType<typeof build>)=>({tick:s.game.currentTick,hash:s.game.getHash(),state:s.snapshot()});
    const phase=(s:ReturnType<typeof build>,snapshot:ReturnType<typeof value>)=>{
        const obj=snapshot.state.world.objects.find(x=>x.id===s.station.id);
        const entries=obj?.traits.filter(t=>t.key===key)??[];if(entries.length!==1)throw Error("Actual crew history missing from world state");
        return {owner:s.station.owner.name,id:s.station.id,phase:entries[0].state};
    };
    const same=(x:unknown,y:unknown)=>JSON.stringify(x)===JSON.stringify(y);
    try {
        const pre=value(a),preIndependent=value(b),prePhase=phase(a,pre);
        b.restore(pre.state);const preAfter=value(b);
        a.capture();b.capture();
        const post=value(a),postIndependent=value(b),postPhase=phase(a,post);
        b.restore(post.state);const postAfter=value(b);
        const invalid:[string,(rows:{key:string;state:unknown}[])=>void][]=[
            ["omitted",rows=>rows.splice(rows.findIndex(r=>r.key===key),1)],
            ["forged-original",rows=>{rows.find(r=>r.key===key)!.state={version:1,phase:"original"};}],
            ["malformed",rows=>{rows.find(r=>r.key===key)!.state={version:1,phase:"bad"};}],
            ["duplicate",rows=>{rows.push(clone(rows.find(r=>r.key===key)!));}],
        ];
        const refusals=invalid.map(([name,mutate])=>{
            const bad=clone(post.state),record=bad.world.objects.find(x=>x.id===b.station.id)!;mutate(record.traits);
            const exactBefore=value(b);let error="";
            try{b.restore(bad);}catch(e){error=String(e);}
            return {name,rejected:/Ares ordinary building crew provenance/.test(error),unchanged:same(value(b),exactBefore)};
        });
        const live=a.finish(),restored=b.finish();
        return {prePhase,postPhase,preIndependent:same(pre,preIndependent),preRestored:same(pre,preAfter),
            postIndependent:same(post,postIndependent),postRestored:same(post,postAfter),refusals,live,restored};
    } finally {a.close();b.close();}
}

/** Matched authored worlds, same exact input and timing. Capture the complete
 * raw generator cursor, all words and last draw before/after actual lethal
 * fire. No synthetic RNG calls, hashes are not the equality witness. */
export function runBuildingCrewPrngParity(options:Options) {
    const actually=(o:Options)=>{
        const s=build(o);
        try {
            const before=clone(s.game.prng.captureState()),result=s.finish(),after=clone(s.game.prng.captureState());
            return {before,after,result};
        } finally {s.close();}
    };
    return {authored:actually(options),omitted:actually({...options,mode:"omitted"})};
}
