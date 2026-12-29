import {IniFile} from "@/data/IniFile";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {EventType} from "@/game/event/EventType";
import {WarheadDetonateFxHandler} from "@/engine/renderable/fx/handler/WarheadDetonateFxHandler";
import {startNpatchImpactAirburstScenario} from "./NpatchImpactAirburstScenario";

export function startRipple(edition:NpatchEdition,flag:"yes"|"no"|"missing"="yes",mode:"ordinary"|"animation"|"particle"|"legacy"="ordinary",onRipple?:(fx:any)=>void) {
    const state=startNpatchImpactAirburstScenario(edition,1,"none",false,true,false,false,.5,false,undefined,(rules,art)=>{
        rules.mergeWith(new IniFile(`[ParentWH]
${flag==="missing"?"":"UseRippleEffect="+flag}
${mode==="animation"?"AnimList=AfterGlow":""}
${mode==="legacy"?"Ripple.Radius=4":""}
[Warheads]
4=GlowWH
[GlowWH]
UseRippleEffect=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0.5
PercentAtMax=100%
[Animations]
0=AfterGlow
[Particles]
0=AuthoredCloud
[AuthoredCloud]
BehavesLike=Gas
MaxEC=3
Damage=2
DamageRange=1
Warhead=GlowWH`));
        art.mergeWith(new IniFile("[AfterGlow]\nDamage=3\nWarhead=GlowWH\nStart=0\nEnd=1\nLoopCount=1\nRate=900"));
    });
    const {game}=state, pre=state.read();
    const impacts:any[]=[],rings:any[]=[],anims:any[]=[];
    const handler=new WarheadDetonateFxHandler(game as any,{
        addEffect:(fx:any)=>{fx.create3DObject();rings.push({tick:game.currentTick,position:fx.get3DObject().position.toArray()});if(onRipple)onRipple(fx);else fx.dispose();},
        createTransientAnim:(name:string,configure:any)=>{const event:any={name,tick:game.currentTick,setPosition:(p:any)=>event.position=p.toArray()};configure(event);anims.push(event);}
    } as any);handler.init();
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>impacts.push({tick:game.currentTick,wh:e.target.rules.name,pos:e.position.toArray(),ripple:e.npatchImpactRipple===true}));
    const cloud=()=>{const target=game.world.getObjectById(pre.center) as any;
        // The public particle API is not an ordinary projectile. Exercise it independently.
        game.spawnAresDamageParticle("AuthoredCloud",target.position.worldPosition.toArray(),game.world.getObjectById(pre.source));
    };
    return {game,fire:state.attack,cloud,step:state.step,read:()=>({state:state.read(),rings:rings.slice(),impacts:impacts.slice(),anims:anims.map(a=>({name:a.name,tick:a.tick,position:a.position,radius:a.rippleRadius}))}),dispose(){handler.dispose();state.dispose();}};
}
