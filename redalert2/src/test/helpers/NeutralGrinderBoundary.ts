import {neutralCaptureScenario as scenario} from "./PlayerNeutralCaptureScenario";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {Replay} from "@/network/gamestate/Replay";
export function neutralGrinderBoundary(){
    const a=scenario(undefined,"grinder"),ordinary=scenario(undefined,"west");
    try{
        a.begin();ordinary.begin();a.step(8);ordinary.step(8);
        const pending=a.view(),original=JSON.stringify(captureWorldState(a.game)),ext=JSON.stringify(captureExtensionState(a.game));
        const fraud=JSON.parse(JSON.stringify(captureWorldState(ordinary.game))),results:any[]=[];
        const key=(s:any)=>s.objects.find((o:any)=>o.id===a.actor.id).traits.find((t:any)=>Array.isArray(t.state?.tasks)&&Array.isArray(t.state?.orders));
        for(const variant of ["honest","wallet","forged","dual omission"]){
            const bad=JSON.parse(original),o=key(bad);if(variant==="forged")o.state=key(fraud).state;
            if(variant==="dual omission"){o.state.tasks=[];o.state.orders=[];}
            if(variant!=="honest")bad.players.find((p:any)=>p.index===a.actor.owner.playerListIndex).credits=777;
            let msg="";try{a.restore(bad);}catch(e){msg=String(e);}
            results.push({variant,msg,unmodified:JSON.stringify(captureWorldState(a.game))===original&&JSON.stringify(captureExtensionState(a.game))===ext,credits:a.local.credits});
        }
        const replay=new Replay();replay.unserialize(a.save());const c=scenario(replay,"grinder");let coldError="";try{c.step(8);}catch(e){coldError=String(e);}finally{c.dispose();}
        const rows=a.advance(60),done=a.view(),settled=captureWorldState(a.game),settledDraws=a.repeat(settled),settledSame=JSON.stringify(captureWorldState(a.game))===JSON.stringify(settled);return {settledDraws,settledSame,coldError,grinding:a.host.rules.grinding,pending,results,done,captures:a.captures,consumedAt:rows.find(o=>!o.present)?.tick,ordinary:ordinary.view().order};
    }finally{a.dispose();ordinary.dispose();}
}
