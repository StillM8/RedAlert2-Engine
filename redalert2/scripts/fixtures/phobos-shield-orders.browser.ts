// No original-game media or network. Buttons feed the same order API used by the client.
import "@/setupThreeGlobal";
import { startShieldMission } from "@/test/helpers/PhobosShieldMissionScenario";
import { shieldLimitsEncounter } from "@/test/helpers/PhobosShieldLimitsScenario";
import { shieldBreakEncounter } from "@/test/helpers/PhobosShieldBreakScenario";
import { shieldRecovery } from "@/test/helpers/PhobosShieldRecoveryScenario";
import { dual, healing, actor } from "@/test/helpers/PhobosShieldTargetingScenario";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";
let g: ReturnType<typeof startOpenTransportScenario> | undefined;
let recipient: any;
const out=document.createElement("output");
function write() {
    if (!g) return;
    out.textContent=JSON.stringify([g.game.currentTick,recipient.healthTrait.getHitPoints(),recipient.phobosShieldTrait?.getHitPoints()]);
}
function button(label:string, action:()=>void) {
    const el=document.createElement("button");el.textContent=label;
    el.onclick=()=>{action();write();};document.body.append(el);
}
button("Load duel",()=>{g?.dispose(); g=startOpenTransportScenario("default",dual(true)); recipient=g.target;});
button("Load repair",()=>{g?.dispose();g=healing(5);recipient=actor(g,"RIDER");});
button("Load capped hits",()=>{g?.dispose();g=shieldLimitsEncounter("ReceivedDamage.Maximum=15");recipient=g.target;});
button("Load breaker",()=>{g?.dispose();g=shieldBreakEncounter("Shield.AffectTypes=Other\nShield.Break.Types=Barrier");recipient=g.target;});
button("Load recovery",()=>{g?.dispose();g=shieldRecovery("Respawn=50%\nRespawn.Rate=.01\nSelfHealing=6.5\nSelfHealing.Rate=.01",30);recipient=g.target;});
button("Stop",()=>{g!.stop();});
button("Issue order",()=>{if(!g)throw Error("Load a scenario first");g.attack(actor(g,"VAN").id,recipient.id);});
button("Wait for impact",()=>{
    if(!g)throw Error("Load a scenario first");
    const [body,shield]=[recipient.healthTrait.getHitPoints(),recipient.phobosShieldTrait.getHitPoints()];
    for(let i=0;i<140;++i){
        g.step();if(body!==recipient.healthTrait.getHitPoints()||shield!==recipient.phobosShieldTrait.getHitPoints())return;
    }
});
document.body.append(out);
let mission:ReturnType<typeof startShieldMission>|undefined;
const vars=document.createElement("output");vars.id="vars";
function reportMission(){vars.textContent=JSON.stringify(mission!.read());}
button("Start mission",()=>{g?.dispose();g=undefined;mission?.dispose();mission=startShieldMission();mission.step(15);reportMission();});
button("Attack marked depot",()=>{mission!.attack();reportMission();});
button("Advance to next hit",()=>{const old=mission!.read();for(let i=0;i<140;i++){mission!.step();const now=mission!.read();
    if(old[1]!==now[1]||old[2]!==now[2])break;}reportMission();});
document.body.append(vars);
