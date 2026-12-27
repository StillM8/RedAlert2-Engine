import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

export type ScatterRoute="inviso"|"arcing";

/** Observe actual game detonation events following a single ordinary player
 * Attack order and real affected structure hit points. The deterministic
 * match seed is held constant; no aim point/RNG/trajectory is injected.
 */
export function startNpatchScatterScenario(
    edition:NpatchEdition, localRadius?:number, global=2,
    inaccurate=true, flakScatter=true, route:ScatterRoute="inviso", peer=false,
) {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[CombatDamage]
BallisticScatter=${global}
[AudioVisual]
Gravity=6
[VAN]
Strength=200
Armor=steel
ROT=15
Turret=yes
Sight=12
Primary=TestScatter
CanPassiveAquire=no
[TestScatter]
Damage=5
ROF=18
Range=9
Speed=100
Projectile=TestScatterProjectile
Warhead=TestScatterWH
[TestScatterProjectile]
Inviso=${route==="inviso"?"yes":"no"}
Arcing=${route==="arcing"?"yes":"no"}
Inaccurate=${inaccurate?"yes":"no"}
FlakScatter=${flakScatter?"yes":"no"}
AG=yes
AA=no
${localRadius===undefined?"":"ScatterRadius="+localRadius}
${peer?`[VehicleTypes]
1=OTHER
[OTHER]
Strength=200
Armor=steel
Speed=6
ROT=15
Turret=yes
Sight=12
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=TestPeer
CanPassiveAquire=no
[TestPeer]
Damage=5
ROF=18
Range=9
Speed=100
Projectile=TestPeerProjectile
Warhead=TestScatterWH
[TestPeerProjectile]
Inviso=yes
Inaccurate=yes
FlakScatter=yes
AG=yes
AA=no`:""}
[TestScatterWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=1
PercentAtMax=1
[DEPOT]
Strength=2000
`));
    if(peer)graphics.mergeWith(new IniFile("[OTHER]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored local scatter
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
1=Amber,DEPOT,256,26,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,DEPOT,256,26,23,0,None,0,0,1,Guard,0,0,0,0,0
4=Amber,DEPOT,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
${peer?"1=Blue,OTHER,256,22,23,0,Guard,None,0,0,0,0,0,0":""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const objects=game.world.getAllObjects() as any[];
    const shooter=objects.find(o=>o.name==="VAN"&&o.owner===local);
    const other=objects.find(o=>o.name==="OTHER"&&o.owner===local);
    const buildings=objects.filter(o=>o.name==="DEPOT"&&o.owner!==local)
        .sort((a,b)=>a.tile.rx-b.tile.rx||a.tile.ry-b.tile.ry);
    const target=buildings.find(o=>o.tile.rx===26&&o.tile.ry===22);
    if(!shooter||!target||buildings.length!==4||(peer&&!other))throw Error("Missing scatter fixture");
    const shots:number[]=[], impacts:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter||e.gameObject===other)shots.push(game.currentTick);});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
        if((e.sourceObject!==shooter&&e.sourceObject!==other)||e.target.rules.name!=="TestScatterWH")return;
        impacts.push({source:e.sourceObject.name,tick:game.currentTick, tile:[e.centerTile.rx,e.centerTile.ry],
            position:[e.position.x,e.position.y,e.position.z],
            health:buildings.map(o=>o.healthTrait.getHitPoints())});
    });
    return {
        read:()=>({tick:game.currentTick,target:[target.position.worldPosition.x,target.position.worldPosition.y,target.position.worldPosition.z],
            hp:buildings.map(o=>o.healthTrait.getHitPoints()),shots:shots.slice(),impacts:impacts.slice()}),
        attack:()=>actions.orderUnits(other?[shooter.id,other.id]:[shooter.id],OrderType.Attack,target.id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
