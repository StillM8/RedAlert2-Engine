import {campaignRedeployBattle,type RedeployConfig} from "../../src/test/helpers/PhobosCampaignRedeploy";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof campaignRedeployBattle>|undefined,cfg:RedeployConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,act:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=act;document.body.append(el);}
w.mountRedeploy=(c:RedeployConfig)=>{close();cfg=c;save=undefined;b=campaignRedeployBattle(c);b.step(3);
    button("Buy MCV",()=>b!.buy());button("Damage test MCV",()=>b!.damage());button("Drive and deploy",()=>b!.setup());
    button("Pack and move",()=>b!.moveOut());button("Pack and move again",()=>b!.moveOut(21,25));button("Redeploy",()=>b!.deployAgain());
    button("Issue pack move",()=>b!.orderMove());button("Issue deploy",()=>b!.orderDeploy());
    button("Save settled yard",()=>{save=b!.snapshot();});button("Load fresh yard",()=>{if(!save)throw Error("No settled checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=campaignRedeployBattle(cfg,r);b.step(r.finishedTick!);});
    return b.read();
};
w.redeployRead=()=>b!.read();
w.redeployCursor=()=>b!.cursor();
w.redeployTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.closeRedeploy=close;
