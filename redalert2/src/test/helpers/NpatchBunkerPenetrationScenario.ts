import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

/** Three actual infantry occupy a building, in a known order via ordinary
 * Occupy commands; the attacker issues an actual Attack (or forced ground
 * attack for the damage-mask control). No occupancy, health or death state
 * is written by the fixture.
 */
export function startNpatchBunkerPenetrationScenario(
    edition:NpatchEdition, protection?:number, penetration?:number,
    bio=false, area=false, enemyMask=false, neutral=false, combinedEffect?:"exposed"|"shielded"|"pulse",
) {
    const cfg=rules.clone(), graphics=art.clone();
    const bunkerName=bio?"YAPOWR":"TESTBUNKER";
    cfg.mergeWith(new IniFile(`[VAN]
Strength=200
Armor=steel
ROT=15
Turret=yes
Sight=12
Primary=TestBuster
CanPassiveAquire=no
[TestBuster]
Damage=5
ROF=600
Range=10
Speed=100
Projectile=TestInstant
Warhead=TestBusterWH
[TestBusterWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=${area||enemyMask?2:0}
PercentAtMax=1
${penetration===undefined?"":"BunkerPenetrationLevel="+penetration}
${enemyMask?"DoesntAffectEnemies=yes":""}
[TestInstant]
Inviso=yes
AG=yes
[BuildingTypes]
1=${bunkerName}
[${bunkerName}]
Strength=1000
Cost=1000
Armor=steel
Owner=Indigo,Ochre
Sight=8
${bio?"Power=100":"CanBeOccupied=yes\nMaxNumberOccupants=3"}
${protection===undefined?"":"BunkerProtectionLevel="+protection}
[MECHANIC]
Strength=100
Cost=100
Engineer=no
Occupier=yes
CanPassiveAquire=no
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
`));
    if(combinedEffect)cfg.mergeWith(new IniFile(`[AttachEffectTypes]
0=ExposeBunker
[Warheads]
74=TestBusterWH
[ExposeBunker]
Duration=20
ArmorMultiplier=0.5
[ShieldTypes]
0=BunkerBarrier
[BunkerBarrier]
Strength=30
Armor=steel
[${bunkerName}]
${combinedEffect==="shielded"||combinedEffect==="pulse"?"ShieldType=BunkerBarrier":""}
Powered=no
[TestBusterWH]
AttachEffect.AttachTypes=ExposeBunker
${combinedEffect==="pulse"?"EMEffect=yes":""}`));
    graphics.mergeWith(new IniFile(`[${bunkerName}]\nFoundation=${area?"2x2":"1x1"}\n`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored bunker occupancy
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
1=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
2=${neutral?"Civilian":"Amber"},${bunkerName},256,26,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Amber,MECHANIC,256,25,22,1,Guard,0,None,0,0,0,0,0
1=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0,0
2=Amber,MECHANIC,256,25,23,1,Guard,0,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,combinedEffect?"0.4.0.2":"none");
    const amber=game.getPlayerByName("Amber");
    const objects=game.world.getAllObjects() as any[];
    const shooter=objects.find(o=>o.name==="VAN"&&o.owner===local);
    const building=objects.find(o=>o.name===bunkerName);
    const entrants=objects.filter(o=>o.name==="MECHANIC"&&o.owner===amber).sort((a,b)=>a.id-b.id);
    if(!shooter||!building||entrants.length!==3)throw Error("Missing authored bunker fixture");
    const initialOwner=building.owner.name, initialNeutral=building.owner.isNeutral===true;
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,amber.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});
    amberTurns.init();
    const amberActions=new ActionsApi(game as any,factory,queue,amber);
    const shots:number[]=[], deaths:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter)shots.push(game.currentTick);});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(entrants.includes(e.target))deaths.push({id:e.target.id,tick:game.currentTick,attributed:e.attackerInfo?.obj===shooter});
    });
    const read=()=>({tick:game.currentTick,hp:building.healthTrait.getHitPoints(),owner:building.owner.name,originalOwner:initialOwner,originalNeutral:initialNeutral,
        temporary:building.garrisonTrait.isTemporarilyOccupied(),
        entryIds:entrants.map(x=>x.id),occupants:building.garrisonTrait.captureState().occupantObjectIds,
        deaths:deaths.slice(),shots:shots.slice(),alive:entrants.filter(o=>!o.isDestroyed).map(o=>o.id),
        ownerLedger:entrants.filter(o=>amber.getOwnedObjects(true).includes(o)).map(o=>o.id),
        batteryPower:building.rules.occupantsPowerBonus??0,shield:building.phobosShieldTrait?.getHitPoints?.()??null,
        effect:building.phobosInnateEffectTrait?.captureState?.()??null,emp:building.empTrait?.getRemainingFrames?.()??0});
    try {
        for(const entry of entrants){
            const previous=building.garrisonTrait.getOccupantCount();
            amberActions.orderUnits([entry.id],OrderType.Occupy,building.id);
            for(let n=0;n<180&&building.garrisonTrait.getOccupantCount()===previous;n++)
                amberTurns.doGameTurn(game.currentTick*amberTurns.getTurnMillis());
            if(building.garrisonTrait.getOccupantCount()!==previous+1)
                throw Error("Authored infantry didn't enter: "+JSON.stringify(read()));
        }
    }catch(e){turns.dispose();amberTurns.dispose();game.dispose();throw e;}
    amberTurns.dispose();
    return {
        read,
        attack:()=>enemyMask?actions.orderUnits([shooter.id],OrderType.ForceAttack,26,22):
            actions.orderUnits([shooter.id],OrderType.Attack,building.id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
