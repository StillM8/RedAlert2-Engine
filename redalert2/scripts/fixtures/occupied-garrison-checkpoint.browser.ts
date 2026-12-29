import {occupiedGarrisonCheckpoint} from "../../src/test/helpers/OccupiedGarrisonCheckpoint";
import {Replay} from "../../src/network/gamestate/Replay";
import {captureWorldState} from "../../src/game/state/WorldStateSnapshot";
import {captureExtensionState} from "../../src/game/state/ExtensionStateSnapshot";
type Config={neutral:boolean;elite:boolean;order:number[]};
let b:ReturnType<typeof occupiedGarrisonCheckpoint>|undefined,cfg:Config,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,fn:()=>void){const x=document.createElement("button");x.textContent=label;x.onclick=fn;document.body.append(x);}
function controls(){
    button("Enter garrison",()=>b!.enter(cfg.order));
    button("Fire standard building",()=>{const old=b!.read().hp;b!.standardHit();b!.until(()=>b!.read().hp<old);});
    button("Fire garrison primary",()=>b!.hit());
    button("Save settled battle",()=>save=b!.save());
    button("Load fresh battle",()=>{if(!save)throw Error("No checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=occupiedGarrisonCheckpoint(cfg.neutral,r,cfg.elite);b.step(r.finishedTick);});
    button("Evacuate garrison",()=>b!.leave());
}
w.mountOccupiedGarrison=(c:Config)=>{close();cfg=c;b=occupiedGarrisonCheckpoint(c.neutral,undefined,c.elite);save=undefined;controls();return b.read();};
w.readOccupiedGarrison=()=>b!.read();
w.occupiedGarrisonEvents=()=>b!.events;
w.occupiedGarrisonWaitDamage=(hp:number)=>{b!.until(()=>b!.read().hp<hp);return b!.read();};
w.occupiedGarrisonTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return {read:b!.read(),prng:captureWorldState(b!.game).prng};});
w.occupiedGarrisonCheckpoint=()=>({world:captureWorldState(b!.game),extension:captureExtensionState(b!.game)});
w.closeOccupiedGarrison=close;
