import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { GattlingTrait } from "@/game/gameobject/trait/GattlingTrait";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

/** Actual skirmish attack and stop orders, no injected stages, cooldown, or
 * damage. All three weapon pairs are defined with distinct ground/air labels.
 */
export function startNpatchGattlingScenario(edition:NpatchEdition, cyclic?:boolean, elite=false, isGattling=true, malformed=false, rate=1, aresCycle=false) {
    const cfg=rules.clone(), graphics=art.clone();
    const weapons=Array.from({length:6},(_,i)=> {
        const stage=Math.floor(i/2)+1;
        return [false,true].map(isElite=>{
            const name=(isElite?"Elite":"")+"Stage"+stage+(i%2?"Air":"Ground");
            return `[${name}]
Damage=${stage+(isElite?3:0)}
ROF=4
Range=9
Speed=100
Projectile=${i%2?"TestAir":"TestGround"}
Warhead=DAMAGE`;
        }).join("\n");
    }).join("\n");
    const slots=Array.from({length:6},(_,i)=>{
        const stage=Math.floor(i/2)+1;
        const name="Stage"+stage+(i%2?"Air":"Ground");
        return `Weapon${i+1}=${name}\nEliteWeapon${i+1}=Elite${name}`;
    }).join("\n");
    cfg.mergeWith(new IniFile(`[General]
VeteranRatio=100
[VAN]
Strength=200
Armor=steel
Cost=120
ROT=15
Turret=yes
Sight=10
Trainable=yes
CanPassiveAquire=no
IsGattling=${isGattling?"yes":"no"}
${cyclic===undefined?"":"IsCyclicGattling="+(cyclic?"yes":"no")}
${aresCycle?"Gattling.Cycle=yes":""}
WeaponCount=6
WeaponStages=3
Stage1=16
Stage2=${malformed?12:40}
Stage3=66
EliteStage1=10
EliteStage2=24
EliteStage3=45
RateUp=${rate}
RateDown=4
${slots}
[TestGround]
Inviso=yes
AG=yes
AA=no
[TestAir]
Inviso=yes
AG=no
AA=yes
${weapons}
[DEPOT]
Strength=10000
Cost=1200
`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored cyclic stages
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
0=Blue,VAN,256,22,22,0,Guard,None,${elite?2:0},0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const objects=game.world.getAllObjects() as any[];
    const van=objects.find(o=>o.name==="VAN"&&o.owner===local);
    const target=objects.find(o=>o.name==="DEPOT"&&o.owner!==local);
    if(!van||!target)throw Error("Missing staged fixture");
    const trait=van.traits.find(GattlingTrait) as GattlingTrait|undefined;
    const shots:{weapon:string;tick:number}[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===van)shots.push({weapon:e.weapon.name,tick:game.currentTick});
    });
    const read=()=>({tick:game.currentTick,stage:trait?.getStage()??null,counter:trait?.getCounter()??null,
        rank:van.veteranLevel,primary:van.primaryWeapon?.name??null,secondary:van.secondaryWeapon?.name??null,
        hp:target.healthTrait.getHitPoints(),shots:shots.slice()});
    return {
        read, attack:()=>actions.orderUnits([van.id],OrderType.Attack,target.id),
        stop:()=>actions.orderUnits([van.id],OrderType.Stop),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
