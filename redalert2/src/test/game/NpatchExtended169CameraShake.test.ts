import {expect,test} from "bun:test";
import {startCameraShake,type ShakeSettings} from "@/test/helpers/NpatchCameraShakeScenario";
function play(settings:ShakeSettings){const g=startCameraShake(settings);try{g.fire();const frames:Array<{at:number;xy:number[]}>=[],hashes:number[]=[];
    for(let i=0;i<35;i++){const xy=g.tickAndDraw()!;hashes.push(g.game.getHash());if(xy.some(v=>v!==0))frames.push({at:i,xy});}
    return {frames,hashes,visibility:g.visibility,final:g.read(),expired:g.expire()};
}finally{g.dispose();}}
test("ordinary real order: shot shakes the viewing battlefield at launch; impact separately moves the frame in opposite signed directions",()=>{
    const a=play({view:"both",mode:"both"});expect(a.visibility).toEqual({source:true,target:true});expect(a.final.shots).toHaveLength(1);
    expect(a.frames).toEqual([{at:a.final.shots[0].tick,xy:[5,-3]},{at:a.final.impacts[0].tick,xy:[-7,4]}]);
    expect(a.final.hp).toBe(112);expect(a.expired).toEqual([0,0]);
});
test("local fire follows source, global impacts can be offscreen, local impacts follow destination independently",()=>{
    const shooter=play({view:"source",mode:"both"}),dest=play({view:"target",mode:"both"}),remote=play({view:"neither",mode:"both"});
    expect(shooter.visibility).toEqual({source:true,target:false});expect(dest.visibility).toEqual({source:false,target:true});expect(remote.visibility).toEqual({source:false,target:false});
    expect(shooter.frames.map(f=>f.xy)).toEqual([[5,-3],[-7,4]]);
    expect(dest.frames.map(f=>f.xy)).toEqual([[-7,4]]);
    expect(remote.frames.map(f=>f.xy)).toEqual([[-7,4]]);
    expect(play({view:"source",mode:"localImpact"}).frames).toEqual([]);
    expect(play({view:"target",mode:"localImpact"}).frames.map(f=>f.xy)).toEqual([[-7,4]]);
});
test("visible structure loss uses max HP strictly over positive AudioVisual threshold and the log2 amplitude",()=>{
    for(const [hp,t,xy] of [[128,64,[9,9]],[256,64,[12,12]],[64,64,null],[32,64,null],[128,0,null],[128,-2,null]] as const){const a=play({view:"target",mode:"destruction",hp,threshold:t});
        expect(a.final.losses).toBe(1);expect(a.final.kills).toBe(1);expect(a.frames.map(f=>f.xy)).toEqual(xy?[xy]:[]);
    }
    expect(play({view:"neither",mode:"destruction"}).frames).toEqual([]);
});
test("follow-up animation warhead creates its own impact shake, no weapon-launch impulse",()=>{
    const a=play({mode:"animation"});expect(a.frames).toEqual(a.final.impacts.filter(p=>p.wh==="CustomWH").map(i=>({at:i.tick,xy:[-7,4]})));
    expect(a.frames).toHaveLength(2);
});
test("other profile, no flags, wrong section and reduced motion leave camera steady; matched gameplay hashes across presentation states",()=>{
    for(const o of [{edition:"none",mode:"both"},{edition:"none",mode:"destruction"},{mode:"off"},{mode:"wrongSection"},{mode:"both",reducedMotion:true}] as const)expect(play(o).frames).toEqual([]);
    const a=play({mode:"both"}),b=play({mode:"off"}),c=play({mode:"both",reducedMotion:true});
    expect(a.hashes).toEqual(b.hashes);expect(a.hashes).toEqual(c.hashes);expect(a.final).toEqual(b.final);
});
test("ordinary player-fired Lightning Storm and Psychic Dominator apply their own warhead shake on their real damage tick",()=>{
    for(const mode of ["storm","dominator"] as const){
        const visible=play({mode,view:"target",superLocal:true}),global=play({mode,view:"neither",superLocal:false}),local=play({mode,view:"neither",superLocal:true});
        for(const a of [visible,global,local]){expect(a.final.shots).toHaveLength(0);expect(a.final.hp).toBe(97);expect(a.final.impacts.map(i=>i.wh)).toEqual(["SuperPulse"]);}
        expect(visible.frames).toEqual([{at:visible.final.impacts[0].tick-30,xy:[-7,4]}]);expect(global.frames).toEqual(visible.frames);expect(local.frames).toEqual([]);
    }
});
