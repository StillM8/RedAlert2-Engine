import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { art, rules, solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const survivorCases = ["original", "capture", "none", "omitted", "other-side", "unknown", "non-infantry", "uncrewed", "sale"] as const;
export type SurvivorCase = typeof survivorCases[number];

export function buildingSurvivors(mode: SurvivorCase) {
    const cfg = rules.clone(), graphics = art.clone();
    const troopNames = ["BASIC", "RIGGER", "STEWARD"];
    const overrides = mode === "omitted" ? "" : mode === "other-side" ? "Survivor.Side0=RIGGER" :
        "Survivor.Side0=RIGGER\nSurvivor.Side1=" + (({none:"<none>", unknown:"MISSING", "non-infantry":"VAN"} as Partial<Record<SurvivorCase,string>>)[mode] ?? "STEWARD");
    cfg.mergeWith(new IniFile(`[General]
AlliedCrew=BASIC
SovietCrew=BASIC
AlliedSurvivorDivisor=100
SovietSurvivorDivisor=100
RefundPercent=50%
[BuildingTypes]
1=STATION
[STATION]
Owner=Indigo,Ochre
Armor=steel
Strength=100
Cost=400
Soylent=100
Capturable=yes
Crewed=${mode==="uncrewed"?"no":"yes"}
Unsellable=no
${overrides}
[InfantryTypes]
${troopNames.map((n,i)=>(i+1)+"="+n).join("\n")}
${troopNames.map(n=>"["+n+"]\nStrength=65\nArmor=none\nSpeed=6\nOwner=Indigo,Ochre\nMovementZone=Infantry\nLocomotor={4A582744-9839-11d1-B709-00A024DDAFD1}").join("\n")}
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
ROF=200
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
    graphics.mergeWith(new IniFile("[STATION]\nFoundation=1x1\n"+troopNames.map(n=>"["+n+"]").join("\n")));
    const map = new MapFile().fromString(`[Basic]
Name=Authored survivor identity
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
2=Amber,STATION,100,23,21,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,22,21,1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const amber=game.getPlayerByName("Amber");
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const remoteApi=new ActionsApi(game as any,factory,queue,amber);
    let actor=turns,shots=0,sales=0,deaths=0;
    const step=()=>actor.doGameTurn(game.currentTick*actor.getTurnMillis());
    const until=(condition:()=>boolean)=>{for(let i=0;i<180&&!condition();i++)step();if(!condition())throw Error(mode+": order timed out");};
    const station=game.world.getAllObjects().find(o=>o.owner===amber&&o.name==="STATION")!;
    const engineer=blue.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
    const gun=(mode==="capture"?amber:blue).getOwnedObjects().find(o=>o.name==="VAN")!;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===gun)shots++;});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===station)deaths++;});
    game.events.subscribe(EventType.ObjectSell,()=>sales++);
    try {
        for(let i=0;i<30;i++)step();
        const initial=station.owner.name;
        if(mode==="capture"){
            actions.orderUnits([engineer.id],OrderType.Capture,station.id);
            until(()=>station.owner===blue);
        }
        const owner=station.owner.name;
        if(mode==="sale"){
            actor=remote;remoteApi.sellObject(station.id);until(()=>sales===1);
        }else{
            if(mode==="capture")actor=remote;
            (mode==="capture"?remoteApi:actions).orderUnits([gun.id],OrderType.Attack,station.id);
            until(()=>deaths===1);
        }
        for(let i=0;i<12;i++)step();
        const crew=game.world.getAllObjects().filter(o=>troopNames.includes(o.name)&&o.isSpawned&&!o.isDestroyed)
            .map((o:any)=>({type:o.name,owner:o.owner.name,owned:o.owner.getOwnedObjects().includes(o),health:o.healthTrait.getHitPoints()}));
        return {initial,owner,crew,shots,sales,deaths};
    } finally { game.dispose(); }
}
