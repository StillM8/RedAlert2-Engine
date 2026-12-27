import {campaignRedeployBattle,type RedeployConfig} from "../../src/test/helpers/PhobosCampaignRedeploy";
import {Replay} from "../../src/network/gamestate/Replay";
import {captureWorldState} from "../../src/game/state/WorldStateSnapshot";
import {captureExtensionState} from "../../src/game/state/ExtensionStateSnapshot";
let b:ReturnType<typeof campaignRedeployBattle>|undefined,cfg:RedeployConfig,worldCount=0;
const saves=new Map<string,string>(),w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,act:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=act;document.body.append(el);}
function project({morphs,...state}:any){return state;}
function start(c:RedeployConfig,r?:Replay){worldCount++;return campaignRedeployBattle(c,r);}
w.mountAction510=(c:RedeployConfig)=>{close();cfg=c;saves.clear();b=start(c);b.step(3);
    button("Buy MCV",()=>b!.buy());button("Drive and deploy",()=>b!.setup());
    button("Pack and move",()=>b!.moveOut());button("Issue pack move",()=>b!.orderMove());button("Issue second move",()=>b!.orderMove(21,25));
    button("Issue redeploy",()=>b!.orderDeploy());return b.read();
};
w.action510Read=()=>b!.read();
w.action510Cursor=()=>b!.cursor();
w.action510Trace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.action510Save=(name:string)=>saves.set(name,b!.snapshot());
w.action510Load=(name:string,actionOnly=false)=>{
    const r=new Replay();r.unserialize(saves.get(name)!);if(actionOnly){delete r.worldState;delete r.extensionState;}
    b!.dispose();b=start(cfg,r);b.step(r.finishedTick!);return b.read();
};
w.action510Bad=(name:string)=>{
    const now=project(b!.read()),world=JSON.stringify(captureWorldState(b!.game)),ext=JSON.stringify(captureExtensionState(b!.game));
    const r=new Replay();r.unserialize(b!.snapshot());const s=r as any,ws=s.worldState,es=s.extensionState;
    switch(name){
        case "missing world witness":delete ws.phobosCampaignRedeploy;break;
        case "missing extension witness":delete es.phobosCampaignRedeploy;break;
        case "coherent forged false bit":ws.phobosCampaignRedeploy.enabled=false;es.phobosCampaignRedeploy.enabled=false;break;
        case "initial mismatch":ws.phobosCampaignRedeploy.initial=true;es.phobosCampaignRedeploy.initial=true;break;
        case "extension-only forged false":es.phobosCampaignRedeploy.enabled=false;break;
        case "malformed bool":ws.phobosCampaignRedeploy.enabled="true";break;
        case "unknown key":es.phobosCampaignRedeploy.extra=true;break;
        case "unsupported version":ws.phobosCampaignRedeploy.version=2;break;
        case "missing entire world checkpoint":delete s.worldState;break;
        case "missing entire extension checkpoint":delete s.extensionState;break;
        case "forged stock":ws.phobosCampaignRedeploy={version:1,initial:false,enabled:false};es.phobosCampaignRedeploy={version:1,initial:false,enabled:false};break;
        default:throw Error("Unknown authored mutation");
    }
    if(s.worldState)s.worldState.players.find((p:any)=>p.index===b!.local.playerListIndex).credits=9999;
    const candidate=start(cfg,r);
    try{
        let error="";
        try{candidate.step(r.finishedTick!);}catch(e){error=String(e);}
        return {error,unchanged:JSON.stringify(project(candidate.read()))===JSON.stringify(now)&&
            JSON.stringify(captureWorldState(candidate.game))===world&&JSON.stringify(captureExtensionState(candidate.game))===ext,
            state:project(candidate.read())};
    }finally{candidate.dispose();}
};
w.action510WorldCount=()=>worldCount;
w.closeAction510=close;
