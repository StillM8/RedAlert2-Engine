import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { Replay } from "@/network/gamestate/Replay";
import { startBranchingCampaign } from "../helpers/BranchingCampaign";

function mission(damage: string, options: {effect?: boolean; delay?:string; duration?:number; verses?:string; resume?:Replay} = {}) {
    const rules = new IniFile(`[Animations]
0=HEALFX
[Warheads]
9=RecoveryWH
[RecoveryWH]
Verses=${options.verses??"100%"},100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
AffectsEnemies=no
CellSpread=0
[MECHANIC]
Engineer=no
Armor=none
${options.effect===false?"":`AttachEffect.Animation=HEALFX
AttachEffect.Duration=${options.duration??-1}
AttachEffect.Delay=-1`}
`);
    const art = new IniFile(`[HEALFX]
Damage=${damage}
Damage.Delay=${options.delay??0}
Warhead=RecoveryWH
Rate=900
Start=0
End=9
LoopStart=0
LoopEnd=10
`);
    const b = startBranchingCampaign(options.resume, undefined, 1, s=>s, {edition:"none",rulesOverlay:rules,artOverlay:art});
    const subject=()=>b.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===22)! as any;
    const hp=()=>subject().healthTrait.getHitPoints();
    return {...b, subject, hp,
        damage(n:number){const obj=subject();obj.healthTrait.inflictDamage(n,obj,b.game);},
        trace(n:number){return Array.from({length:n},()=>{b.step();return hp();});}};
}

test("attached negative fractional animation restores HP through normal warhead path and preserves phase cold",()=>{
    const b=mission("-.5");let cold:ReturnType<typeof mission>|undefined;
    try {
        b.damage(10);expect(b.trace(1)).toEqual([40]);
        const save=new Replay();save.unserialize(b.checkpoint());
        cold=mission("-.5",{resume:save});cold.step(b.game.currentTick);
        expect(cold.hp()).toBe(40);
        const trace=[41,41,42,42,43,43,44,44,45,45];
        for(const hp of trace){b.step();cold.step();expect(b.hp()).toBe(hp);expect(cold.hp()).toBe(hp);expect(cold.game.getHash()).toBe(b.game.getHash());}
        expect(b.trace(20).slice(-1)).toEqual([50]);
    } finally {b.dispose();cold?.dispose();}
});
test("no effect / zero or malformed animation damage controls preserve injury",()=>{
    for(const [value,effect] of [["-2",false],["0",true],["bad",true]] as const){
        const b=mission(value,{effect});try {b.damage(10);expect(b.trace(6)).toEqual(Array(6).fill(40));}finally{b.dispose();}
    }
});
test("positive attached damage still flows and uses authored delay",()=>{
    const b=mission("2",{delay:"2"});
    try{expect(b.trace(6)).toEqual([50,48,48,46,46,44]);}finally{b.dispose();}
});

test("healing applies only while the authored effect lasts; Damage.Delay does not delay negative damage",()=>{
    const b=mission("-2",{delay:"5",duration:3});
    try {
        b.damage(20);
        expect(b.trace(6)).toEqual([32,34,36,36,36,36]);
    }finally{b.dispose();}
});
test("authored zero armor coefficient blocks attached healing",()=>{
    const b=mission("-2",{verses:"0%"});
    try{b.damage(10);expect(b.trace(6)).toEqual(Array(6).fill(40));}finally{b.dispose();}
});
