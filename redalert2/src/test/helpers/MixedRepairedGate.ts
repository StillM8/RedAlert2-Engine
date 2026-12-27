import {engineerRepairScenario} from "./PlayerEngineerRepairScenario";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {Replay} from "@/network/gamestate/Replay";
import {AresGateTrait} from "@/game/gameobject/trait/AresGateTrait";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
export function repairedGateRun(mode:"gate"|"wall"){
    const a=engineerRepairScenario(undefined,"ordinary",mode);let b:typeof a|undefined;
    try{
        a.begin();a.step(8);
        const pre=a.view(), bytes=a.save(),record=new Replay();record.unserialize(bytes);b=engineerRepairScenario(record,"ordinary",mode);
        b.step(8);
        const coldAt=b.view(),draws=b.repeat(record.worldState),post=b.view();
        function trace(x:typeof a){
            const walker=x.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.rx===20&&o.tile.ry===22) as any;
            const gate=x.host.traits.getAll().find((t:any)=>t instanceof AresGateTrait) as AresGateTrait|undefined;
            const sounds:any[]=[],cells:number[][]=[],hashes:number[]=[];
            x.game.events.subscribe(EventType.TriggerSoundFx,(e:any)=>{if(e.soundId==="MixedOpen"||e.soundId==="MixedClose")sounds.push([x.game.currentTick,e.soundId]);});
            const read=()=>{const pos=[walker.tile.rx,walker.tile.ry];if(cells.at(-1)?.join()!==pos.join())cells.push(pos);hashes.push(x.game.getHash());};
            for(let i=0;i<112&&x.view().present;i++){x.step();read();}
            const completed=x.view();
            x.actions.orderUnits([walker.id],OrderType.Move,27,22);
            let crossed:number|null=null,openDuringCross=false;
            for(let i=0;i<220;i++){x.step();read();if(walker.tile===x.host.tile){crossed??=x.game.currentTick;openDuringCross||=gate?.isOpen()??false;}}
            return {id:x.host.id,walker:walker.id,completed,cells,hashes,sounds,crossed,openDuringCross,end:x.view(),endCell:[walker.tile.rx,walker.tile.ry],world:captureWorldState(x.game)};
        }
        const live=trace(a),cold=trace(b),same=JSON.stringify(live)===JSON.stringify(cold);return {mode,start:pre,coldAt:sameStart(pre,coldAt),post:sameStart(pre,post),draws,same,host:live.id,walker:live.walker,hp:live.completed.hp,consumed:!live.completed.owned&&!live.completed.present,bank:live.end.credits,ticks:live.hashes.length,cells:live.cells,sounds:live.sounds,crossed:live.crossed,openDuringCross:live.openDuringCross,endCell:live.endCell};
    }finally{b?.dispose();a.dispose();}
}
function sameStart(a:unknown,b:unknown){return JSON.stringify(a)===JSON.stringify(b);}
