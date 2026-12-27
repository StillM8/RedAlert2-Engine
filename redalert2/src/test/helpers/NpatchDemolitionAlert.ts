import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { RadarEventType } from "@/game/rules/general/RadarRules";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type DemolitionAlertCase="hostile"|"stock"|"friendly-force"|"cancel"|"duplicate"|"gun"|"protected"|"dead"|"suppressed";
export function runDemolitionAlert(kind:DemolitionAlertCase="hostile"){
    const cfg=rules.clone().mergeWith(new IniFile(`[CombatDamage]
C4Delay=0.15
[BuildingTypes]
1=WORKS
[WORKS]
Strength=1000
Cost=200
Armor=steel
Owner=Indigo,Ochre
CanC4=yes
Sight=5
[InfantryTypes]
1=FIELDOP
2=GUNOP
[GUNOP]
Strength=100
Owner=Indigo,Ochre
Sight=12
Speed=7
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Primary=KNOCK
CanPassiveAquire=no
CanRetaliate=no
[KNOCK]
Damage=${kind==="dead"?2000:5}
ROF=20
Range=10
FireOnce=yes
Speed=100
Projectile=SPARK
Warhead=DAMAGE
[FIELDOP]
Strength=100
Owner=Indigo,Ochre
Sight=12
Speed=7
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
C4=${kind==="gun"?"no":"yes"}
Primary=MARK
CanPassiveAquire=no
CanRetaliate=no
[MARK]
Damage=5
ROF=20
Range=10
FireOnce=yes
Speed=100
Projectile=SPARK
Warhead=DAMAGE
[SPARK]
Inviso=yes
AG=yes
[Clear]
Foot=100%
Track=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored warning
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
1=30026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=${kind==="friendly-force"?"Blue":"Amber"},WORKS,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,FIELDOP,256,20,22,1,Guard,0,None,0,0,0,0,0
1=Blue,FIELDOP,256,21,23,1,Guard,0,None,0,0,0,0,0
${kind==="dead"||kind==="suppressed"?"2=Blue,GUNOP,256,21,24,1,Guard,0,None,0,0,0,0,0":""}`);
    const {game,local,turns,actions}=startAuthoredNpatchSkirmish(cfg,map,kind==="stock"?"none":"extended-169",art.clone().mergeWith(new IniFile("[WORKS]\nFoundation=1x1\n[FIELDOP]\n[GUNOP]")));
    try {
        const objs=game.world.getAllObjects() as any[];
        const target=objs.find(o=>o.name==="WORKS"), actors=objs.filter(o=>o.name==="FIELDOP");
        const warnings:{tick:number;house:string;armed:boolean;hp:number;tile:number[]}[]=[],eva:{house:string;id:string}[]=[],entryTicks:number[]=[];
        const listeners=[local, game.getPlayerByName("Amber")].map(player=>new SoundHandler(game,{},
            {play:(id:string)=>eva.push({house:player.name,id})},{play(){}},{},{},{},player));
        game.events.subscribe(EventType.RadarEvent,(event:any)=>{
            if(event.radarEventType!==RadarEventType.BaseUnderAttack)return;
            warnings.push({tick:game.currentTick,house:event.target.name,armed:target.c4ChargeTrait.hasCharge(),
                hp:target.healthTrait.getHitPoints(),tile:[event.tile.rx,event.tile.ry]});
            for(const listener of listeners)(listener as any).handleGameEvent(event);
        });
        game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===target)entryTicks.push(game.currentTick);});
        const hashes:number[]=[],step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());hashes.push(game.getHash());};
        const advance=(n:number)=>{while(n-->0)step();};
        const issue=(unit:any)=>actions.orderUnits([unit.id],kind==="friendly-force"?OrderType.ForceAttack:OrderType.Attack,target.id);
        if(kind==="protected")target.invulnerableTrait.setActiveFor(1000,game);
        issue(actors[0]);
        if(kind==="cancel"){advance(1);actions.orderUnits([actors[0].id],OrderType.Stop);}
        let armedTick:number|null=null, armHp:number|null=null, secondEntry=false;
        for(let i=0;i<340;i++){
            if((kind==="dead"&&i===20)||(kind==="suppressed"&&i===65))
                issue(objs.find(o=>o.name==="GUNOP"));
            step();
            if(target.c4ChargeTrait.hasCharge()&&armedTick===null){
                armedTick=game.currentTick-1;armHp=target.healthTrait.getHitPoints();
                if(kind==="duplicate")issue(actors[1]);
            }
            if(target.isDestroyed&&kind!=="dead")break;
        }
        secondEntry=entryTicks.length>=4;
        return {kind,warnings,eva,entryTicks,armedTick,armHp,secondEntry,destroyed:target.isDestroyed,hp:target.healthTrait.getHitPoints(),hashes};
    } finally {turns.dispose();game.dispose();}
}
