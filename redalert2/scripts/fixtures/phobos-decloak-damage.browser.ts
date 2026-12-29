import {decloakDamageBattle,type DecloakDamageConfig} from "../../src/test/helpers/PhobosDecloakDamage";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof decloakDamageBattle>|undefined,cfg:DecloakDamageConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,fn:()=>void){const x=document.createElement("button");x.textContent=label;x.onclick=fn;document.body.append(x);}
function controls(){
    button("Force fire at target cell",()=>b!.hit());
    button("Force fire ordinary followup",()=>b!.ordinaryHit());
    button("Move sensor into range",()=>b!.detect());
    button("Launch damage pulse",()=>b!.pulse());
    button("Save battle",()=>save=b!.snapshot());
    button("Load fresh battle",()=>{if(!save)throw Error("No checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=decloakDamageBattle(cfg,r);b.step(r.finishedTick!);});
}
w.mountDecloakDamage=(c:DecloakDamageConfig)=>{close();cfg=c;b=decloakDamageBattle(c);save=undefined;controls();return b.read();};
w.readDecloakDamage=()=>b!.read();
w.decloakDamageEvents=()=>b!.events;
w.decloakWaitReady=()=>b!.ready();
w.decloakWaitImpact=(n:number)=>{b!.until(()=>b!.events.impacts.length>=n);return b!.read();};
w.decloakWaitBodyDamage=()=>{b!.until(()=>b!.events.damage.length===1);return b!.read();};
w.decloakWaitCloak=()=>{b!.until(()=>b!.read().cloak.active);return b!.read();};
w.decloakWaitSensor=()=>{b!.until(()=>b!.read().sensorPos?.join(",")==="23,24");return b!.read();};
w.decloakWaitAirborne=()=>{b!.until(()=>b!.read().inFlight.length===1);return b!.read();};
w.decloakDamageTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.closeDecloakDamage=close;
