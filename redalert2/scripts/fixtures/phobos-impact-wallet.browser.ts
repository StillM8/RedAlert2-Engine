import "@/setupThreeGlobal";
import {Replay} from "@/network/gamestate/Replay";
import {walletCampaign,type WalletConfig} from "@/test/helpers/PhobosImpactWallet";
let g:ReturnType<typeof walletCampaign>|undefined;
let cfg:WalletConfig={};let saved:string|undefined;
const w=window as any;
w.mountWallet=(c:WalletConfig)=>{g?.dispose();cfg=c;g=walletCampaign(c);saved=undefined;return g.read();};
w.walletRead=()=>g?.read();
for (const [name,act] of Object.entries({
    "Order ledger shot":()=>g!.fire(),"Order second shot":()=>g!.otherFire(),"Select firing unit":()=>g!.selectShooter(),
    "Advance one turn":()=>g!.step(),"Advance 100 turns":()=>g!.step(100),
    "Save battle":()=>{saved=g!.snapshot();},
    "Load into fresh battle":()=>{const r=new Replay();r.unserialize(saved!);g!.dispose();g=walletCampaign(cfg,r);g.step(r.finishedTick!);},
})){
    const b=document.createElement("button");b.textContent=name;b.onclick=act;document.body.append(b);
}
