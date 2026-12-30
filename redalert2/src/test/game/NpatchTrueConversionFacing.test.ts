import {expect,test} from "bun:test";
import {startNpatchTrueConversionScenario as fixture} from "@/test/helpers/NpatchTrueConversionScenario";

function scenario(facing:string,targetFacing?:string,mode:"off"|"empty"|"active"="off"){
    return fixture("extended-169",true,targetFacing!==undefined,"ALTFORM",true,"DeployingFacing="+facing,
        targetFacing===undefined?"":"DeployingFacing="+targetFacing,false,mode);
}
function observe(g:ReturnType<typeof fixture>,until:number){
    const trace=[g.read()];
    for(let i=0;i<80&&g.read().forms.length<until&&!g.read().denials.length;i++){g.step();trace.push(g.read());}
    return trace;
}
test("F01 directed ordinary conversion uses real ticked facing, preserves purchase/selection, and emits completion once",()=>{
    const g=scenario("3","0");
    try{
        g.selectAndGroup();const before=g.read();expect(before.direction).toBe(270);g.deploy();
        const first=observe(g,1),end=first.at(-1)!;
        // Real source remains at the same physical cell while turning;
        // no target spawn, source disposal, sound, or money change mid-turn.
        expect(end.type).toBe("ALTFORM");expect(end.direction).toBe(135);
        expect(first.slice(0,-1).every(r=>r.id===before.id&&r.firstPresent&&!r.firstDisposed&&r.forms.length===0&&r.deployEvents.length===0)).toBe(true);
        expect(first.slice(1,-1).some(r=>r.direction!==before.direction&&r.direction!==135)).toBe(true);
        expect(first.every(r=>r.credits===before.credits&&r.purchase===before.purchase&&JSON.stringify(r.tile)===JSON.stringify(before.tile))).toBe(true);
        expect(first.slice(1).every((r,i)=>Math.min((r.direction-first[i].direction+360)%360,(first[i].direction-r.direction+360)%360)<=360*10/256)).toBe(true);
        expect(end.owner).toBe(before.owner);expect(end.selected).toEqual([end.id]);expect(end.group).toEqual([end.id]);
        expect(end.deployEvents.map(e=>e.sound)).toEqual(["TestForwardSound"]);expect(end.forms).toHaveLength(1);
        g.deploy();const back=observe(g,2),last=back.at(-1)!;
        expect(last.type).toBe("VAN");expect(last.direction).toBe(0);expect(last.purchase).toBe(before.purchase);expect(last.credits).toBe(before.credits);
        expect(last.deployEvents.map(e=>e.sound)).toEqual(["TestForwardSound","TestBackSound"]);
        expect(back.slice(1,-1).some(r=>r.direction!==end.direction&&r.direction!==0)).toBe(true);
        console.log("NPATCH_F01_DIRECTED "+JSON.stringify({initial:before.direction,first:first.map(r=>r.direction),reverse:back.map(r=>r.direction),forms:last.forms,sounds:last.deployEvents}));
    }finally{g.dispose();}
});
test("F01 actual Stop cancels a still-turning request; later independent Deploy reaches destination once",()=>{
    const g=scenario("0");
    try{
        g.selectAndGroup();const before=g.read();g.deploy();for(let i=0;i<2;i++)g.step();
        const moving=g.read();expect(moving.id).toBe(before.id);expect(moving.direction).not.toBe(before.direction);expect(moving.direction).not.toBe(0);
        g.stop();for(let i=0;i<20;i++)g.step();const stopped=g.read();
        expect(stopped.type).toBe("VAN");expect(stopped.id).toBe(before.id);expect(stopped.forms).toEqual([]);expect(stopped.deployEvents).toEqual([]);
        const d=stopped.direction;for(let i=0;i<5;i++)g.step();expect(g.read().direction).toBe(d);
        g.deploy();const fin=observe(g,1).at(-1)!;expect(fin.direction).toBe(0);expect(fin.type).toBe("ALTFORM");expect(fin.forms).toHaveLength(1);expect(fin.credits).toBe(before.credits);
    }finally{g.dispose();}
});
test("F01 exact aligned direction morphs without extra turning, out-of-range and mixed remain held",()=>{
    const aligned=scenario("6");
    try{const b=aligned.read();expect(b.direction).toBe(270);aligned.deploy();const a=observe(aligned,1).at(-1)!;
        expect(a.type).toBe("ALTFORM");expect(a.direction).toBe(b.direction);expect(a.forms).toHaveLength(1);
    }finally{aligned.dispose();}
    for(const [f,m] of [["8","off"],["2.5","off"],["3","empty"]] as const){
        const g=scenario(f,undefined,m);
        try{const b=g.read();g.deploy();const a=observe(g,1).at(-1)!;expect(a.type).toBe("VAN");expect(a.id).toBe(b.id);
            expect(a.direction).toBe(b.direction);expect(a.forms).toEqual([]);expect(a.denials).toHaveLength(1);expect(a.credits).toBe(b.credits);
        }finally{g.dispose();}
    }
});
