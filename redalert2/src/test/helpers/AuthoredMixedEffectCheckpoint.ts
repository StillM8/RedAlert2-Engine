import {IniFile} from "@/data/IniFile";
import {Replay} from "@/network/gamestate/Replay";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";

// Explicitly independent ordinary and legacy status warheads. Authored rules
// only: the ordinary shot goes through firepower, armor and blast falloff;
// the pulse has its own fixed duration/Verses/falloff, never HP or shield damage.
const overlay=new IniFile(`[AttachEffectTypes]
0=MixedFirepower
1=MixedArmor
[MixedFirepower]
Duration=-1
FirepowerMultiplier=1.5
[MixedArmor]
Duration=-1
ArmorMultiplier=2
[ShieldTypes]
0=MixedBarrier
[MixedBarrier]
Strength=30
Armor=steel
[DEPOT]
Strength=200
Armor=steel
Powered=no
ShieldType=MixedBarrier
AttachEffect.AttachTypes=MixedArmor
[MECHANIC]
Engineer=no
Primary=OrdinaryBlast
CanPassiveAquire=no
AttachEffect.AttachTypes=MixedFirepower
AttachEffect.Duration=-1
AttachEffect.FirepowerMultiplier=2
[OrdinaryBlast]
Damage=20
Range=7
ROF=600
Speed=100
Projectile=MixedInstant
Warhead=OrdinaryWH
[OrdinaryWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=2
PercentAtMax=.5
Shield.Penetrate=yes
[VAN]
Strength=200
Turret=yes
ROT=15
Sight=12
Primary=LegacyPulse
CanPassiveAquire=no
[LegacyPulse]
Damage=60
Range=10
ROF=600
Speed=100
Projectile=MixedInstant
Warhead=LegacyWH
[LegacyWH]
EMEffect=yes
Verses=50%,50%,50%,50%,50%,50%,50%,50%,50%,50%,50%
CellSpread=2
PercentAtMax=.5
[MixedInstant]
Inviso=yes
AG=yes
[Warheads]
7=OrdinaryWH
8=LegacyWH`);

export function mixedEffectCheckpoint(saved?:Replay, legacyNamedEffect=false) {
    const fixture=overlay.clone();
    if(legacyNamedEffect)fixture.mergeWith(new IniFile("[AttachEffectTypes]\n2=PulseProbe\n[PulseProbe]\nDuration=20\nArmorMultiplier=0.5\n[LegacyWH]\nAttachEffect.AttachTypes=PulseProbe\n"));
    const g=startBranchingCampaign(saved,undefined,1,s=>s.replace("[Infantry]", "1=Guard,DEPOT,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]")+
        "\n[Units]\n0=Lead,VAN,256,19,23,0,Guard,None,0,0,0,0,0,0",{edition:"0.4.0.2",npatchEdition:"extended-169",rulesOverlay:fixture});
    const all=g.game.world.getAllObjects() as any[];
    const shooter=all.find(o=>o.name==="MECHANIC"&&o.tile.ry===22),pulse=all.find(o=>o.name==="VAN"),
        target=all.find(o=>o.name==="DEPOT"&&o.tile.rx===22),witness=all.find(o=>o.name==="DEPOT"&&o.tile.rx===23);
    if(!shooter||!pulse||!target?.empTrait||!witness?.phobosShieldTrait)throw Error("Missing mixed effect fixture");
    const shots:any[]=[],empEvents:any[]=[];
    g.game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter||e.gameObject===pulse)shots.push({tick:g.game.currentTick,weapon:e.weapon.name});});
    g.game.events.subscribe(EventType.AresEmpStateChange,(e:any)=>{if(e.target===target||e.target===witness)empEvents.push({which:e.target===target?"target":"witness",frames:e.target.empTrait.getRemainingFrames(),tick:g.game.currentTick});});
    const victim=(o:any)=>({id:o.id,body:o.healthTrait.getHitPoints(),shield:o.phobosShieldTrait.getHitPoints(),emp:o.empTrait.getRemainingFrames(),
        shieldState:o.phobosShieldTrait.captureState(),innate:o.phobosInnateEffectTrait.captureState()});
    const state=()=>({tick:g.game.currentTick,shooter:shooter.id,pulse:pulse.id,target:victim(target),witness:victim(witness),
        firepower:shooter.phobosInnateEffectTrait.getFirepower(),effects:shooter.phobosInnateEffectTrait.captureState(),hash:g.game.getHash()});
    const checkpoint=()=>{const r=new Replay();Object.assign(r,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(r=>({...r})),worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});r.finish(g.game.currentTick);return r.serialize();};
    return {...g,shooter,pulse,target,witness,state,checkpoint,shots,empEvents,
        shootPulse:()=>g.actions.orderUnits([pulse.id],OrderType.Attack,target.id),
        shootOrdinary:()=>g.actions.orderUnits([shooter.id],OrderType.Attack,target.id)};
}
