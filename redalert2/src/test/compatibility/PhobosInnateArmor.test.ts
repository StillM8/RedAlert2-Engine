import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {armorScenario} from "@/test/helpers/PhobosArmorScenario";
import {PhobosInnateEffects} from "@/extensions/phobos/InnateEffects";
import {IniFile} from "@/data/IniFile";
test("an actual incoming projectile observes unrestricted and restricted armor passes and disallow precedence",()=>{
    for(const [wh,edition,want] of [["Pale","0.4.0.2",[5,30]],["Ochre","0.4.0.2",[15,30]],["Clear","0.4.0.2",[15,30]],["Pale","none",[60]]] as const){
        const g=armorScenario(wh,edition);try{g.shoot();let old=g.state().hp;const hits=new Set<number>();
            for(let i=0;i<56;i++){g.step();const hp=g.state().hp;if(hp<old)hits.add(old-hp);old=hp;}
            expect([...hits].sort((x,y)=>x-y)).toEqual([...want]);}finally{g.dispose();}
    }
},30000);
test("mid-encounter both armor phases and actual hits continue across a binary checkpoint",()=>{
    const g=armorScenario();let h:ReturnType<typeof armorScenario>|undefined;try{
        g.shoot();g.step(6);const before=g.state(),r=new Replay();r.unserialize(g.snapshot());h=armorScenario("Pale","0.4.0.2",r);h.step(6);
        expect(h.state()).toEqual(before);for(let i=0;i<45;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
        expect(h.state().hp).toBeLessThan(before.hp);
    }finally{g.dispose();h?.dispose();}
},30000);
test("signed division truncates toward zero; invalid zero armor does not poison another declared type",()=>{
    const c=new PhobosInnateEffects(new IniFile("[AttachEffectTypes]\n0=B\n1=Z\n[B]\nDuration=-1\nArmorMultiplier=150%\n[Z]\nArmorMultiplier=0\n[U]\nAttachEffect.AttachTypes=Z,B"));
    const t=c.create("U")!;expect(t.adjustArmor(11,"W")).toBe(7);expect(t.adjustArmor(-11,"W")).toBe(-7);
    expect(c.diagnostics.length).toBe(2);
    const extreme=new PhobosInnateEffects(new IniFile("[AttachEffectTypes]\n0=E\n[E]\nDuration=-1\nArmorMultiplier=1e-300\n[U]\nAttachEffect.AttachTypes=E")).create("U")!;
    expect(extreme.adjustArmor(100,"W")).toBe(100);
});
