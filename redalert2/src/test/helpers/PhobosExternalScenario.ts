import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";
export type ExternalConfig={edition?:PhobosEdition;iron?:boolean;force?:boolean;applyBoth?:boolean;enemy?:boolean;verses?:number;requireVerses?:boolean;
    cumulative?:{max:number;rof:number;duration:number;minRemove:number;maxRemove:number;all?:boolean;onAttach?:boolean;sameSource?:boolean};killFirstAtSecond?:boolean;groups?:{listed:string;remove:string;alsoType?:boolean}};
export function externalScenario(config:ExternalConfig={},r?:Replay){
    const defs=new IniFile(`[AttachEffectTypes]
0=Expose
[Expose]
Duration=5
ArmorMultiplier=0.5
${config.groups?"Groups="+config.groups.listed:""}
${config.cumulative?`Cumulative=yes\nCumulative.MaxCount=${config.cumulative.max}`:""}
PenetratesIronCurtain=${config.iron?"yes":"no"}
${config.force===undefined?"":"PenetratesForceShield="+(config.force?"yes":"no")}
[MECHANIC]
Engineer=no
Primary=Marker
CanPassiveAquire=no
[VAN]
Primary=Cleaner
CanPassiveAquire=no
[DEPOT]
Strength=4000
[Marker]
Damage=10
Range=8
ROF=${config.cumulative?.rof??100}
Speed=100
Warhead=MarkWH
Projectile=Flash
[Cleaner]
Damage=8
Range=8
ROF=100
Speed=100
Warhead=CleanWH
Projectile=Flash
[Flash]
Inviso=yes
AG=yes
[Warheads]
74=MarkWH
75=CleanWH
[MarkWH]
AffectsEnemies=${config.enemy===false?"no":"yes"}
EffectsRequireVerses=${config.requireVerses===false?"no":"yes"}
Verses=${Array(11).fill((config.verses??100)+"%").join(",")}
AttachEffect.AttachTypes=Expose
AttachEffect.DurationOverrides=${config.cumulative?.duration??12}
${config.cumulative?`AttachEffect.CumulativeRefreshAll=${config.cumulative.all?"yes":"no"}\nAttachEffect.CumulativeRefreshAll.OnAttach=${config.cumulative.onAttach?"yes":"no"}\nAttachEffect.CumulativeRefreshSameSourceOnly=${config.cumulative.sameSource===false?"no":"yes"}`:""}
${config.applyBoth?"AttachEffect.RemoveTypes=Expose":""}
[CleanWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
${!config.groups||config.groups.alsoType?"AttachEffect.RemoveTypes=Expose":""}
${config.groups?"AttachEffect.RemoveGroups="+config.groups.remove:""}
${config.cumulative?`AttachEffect.CumulativeRemoveMinCounts=${config.cumulative.minRemove}\nAttachEffect.CumulativeRemoveMaxCounts=${config.cumulative.maxRemove}`:""}`);
    const g=startBranchingCampaign(r,undefined,1,s=>{
        if(config.killFirstAtSecond)s=s.replace("20,22,1,Guard,0,PRIMARYTAG","20,22,1,Guard,0,DEATHTAG")+
            "\n[Tags]\nDEATHTAG=0,Marker lifespan,DEATH\n[Triggers]\nDEATH=Lead,<none>,Marker lifespan,0,1,1,1,0"+
            "\n[Events]\nDEATH=1,47,0,1\n[Actions]\nDEATH=1,32,0,0,0,0,0,0,0\n";
        return s+"\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n";
    },{edition:config.edition??"0.4.0.2",rulesOverlay:defs});
    const objs=g.game.world.getAllObjects(),markers=objs.filter(o=>o.name==="MECHANIC") as any[],cleaner=objs.find(o=>o.name==="VAN") as any,depot=objs.find(o=>o.name==="DEPOT") as any;
    return {...g,depot,markers,cleaner,mark:(i=0)=>g.actions.orderUnits([markers[i].id],OrderType.Attack,depot.id),
        stop:(i:number)=>g.actions.orderUnits([markers[i].id],OrderType.Stop),
        clean:()=>g.actions.orderUnits([cleaner.id],OrderType.Attack,depot.id),state:()=>({t:g.game.currentTick,hp:depot.healthTrait.getHitPoints(),id:depot.id,hash:g.game.getHash(),
            phase:depot.phobosInnateEffectTrait?.captureState()??null}),snapshot:()=>{const s=new Replay();Object.assign(s,{gameOpts:g.replay.gameOpts,
                actionRecords:g.replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});s.finish(g.game.currentTick);return s.serialize();}};
}
