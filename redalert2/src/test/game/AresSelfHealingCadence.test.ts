import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { Replay } from "@/network/gamestate/Replay";
import { SelfHealingTrait } from "@/game/gameobject/trait/SelfHealingTrait";
import { startBranchingCampaign } from "../helpers/BranchingCampaign";

function mission(tags: string, resume?: Replay, globalRate = ".01") {
    const b = startBranchingCampaign(resume, undefined, 1, source => source, {
        edition: "none", rulesOverlay: new IniFile(`[General]\nRepairRate=${globalRate}\n[MECHANIC]\n` + tags)
    });
    const unit = () => b.game.world.getAllObjects().find((o:any) => o.name === "MECHANIC" && o.tile.ry === 22)! as any;
    const hp = () => unit().healthTrait.getHitPoints();
    return { ...b, unit, hp, damage(n:number){ unit().healthTrait.inflictDamage(n, unit(), b.game); },
        trace(n:number){return Array.from({length:n}, () => {b.step();return hp();});} };
}

test("authored infantry regeneration repeats every nine simulation ticks, never above its 50% cap", () => {
    const b = mission("SelfHealing=yes\nSelfHealing.Rate=.01\nSelfHealing.Amount=4\nSelfHealing.Max=50%");
    try {
        b.damage(35); // 15/50
        expect(b.trace(1)).toEqual([19]);
        expect(b.trace(9)).toEqual([...Array(8).fill(19),23]);
        expect(b.trace(9)).toEqual([...Array(8).fill(23),25]);
        expect(b.trace(20)).toEqual(Array(20).fill(25));
    } finally { b.dispose(); }
});
test("stock no-ability control stays damaged, malformed authoring falls back to retail cadence", () => {
    const plain = mission("SelfHealing.Rate=.01\nSelfHealing.Amount=5");
    const fallback = mission("SelfHealing=yes\nSelfHealing.Rate=oops\nSelfHealing.Amount=oops\nSelfHealing.Max=oops");
    try {
        plain.damage(10); fallback.damage(10);
        expect(plain.trace(10)).toEqual(Array(10).fill(40));
        expect(fallback.trace(10)).toEqual([...Array(9).fill(41),42]);
    } finally { plain.dispose();fallback.dispose(); }
});
test("combat-delayed and partially elapsed self-healing survive a strict serialized cold checkpoint", () => {
    const tags = "SelfHealing=yes\nSelfHealing.Rate=.01\nSelfHealing.CombatDelay=5\nSelfHealing.Amount=4";
    const b = mission(tags); let cold:ReturnType<typeof mission>|undefined;
    try {
        b.damage(20);
        expect(b.trace(5)).toEqual([30,30,30,30,34]);
        b.step(3); b.damage(2);b.step(2);
        const r = new Replay();r.unserialize(b.checkpoint());
        cold = mission(tags,r);cold.step(b.game.currentTick);
        expect(cold.hp()).toBe(b.hp());
        expect(cold.unit().traits.get(SelfHealingTrait).captureState()).toEqual(b.unit().traits.get(SelfHealingTrait).captureState());
        for(let i=0;i<24;i++){ b.step();cold.step();expect(cold.hp()).toBe(b.hp());expect(cold.game.getHash()).toBe(b.game.getHash()); }
    } finally { b.dispose();cold?.dispose(); }
});

test("earned SELF_HEAL starts at promotion, uses rank overrides and resumes without replaying the promotion", () => {
    const tags = "Trainable=yes\nVeteranAbilities=SELF_HEAL\nSelfHealing.Rate=.01\nSelfHealing.VeteranAmount=3\nSelfHealing.VeteranMax=50%";
    const b=mission(tags);let cold:ReturnType<typeof mission>|undefined;
    try {
        b.damage(30);expect(b.trace(10)).toEqual(Array(10).fill(20));
        b.unit().veteranTrait.promote(1,b.game);expect(b.trace(3)).toEqual([23,23,23]);
        const save=new Replay();save.unserialize(b.checkpoint());cold=mission(tags,save);cold.step(b.game.currentTick);
        for(let i=0;i<15;i++){b.step();cold.step();expect(cold.hp()).toBe(b.hp());expect(cold.game.getHash()).toBe(b.game.getHash());}
        expect(cold.hp()).toBe(25);
    } finally {b.dispose();cold?.dispose();}
});
test("shared Amount and Max override rank values; stock ability uses General RepairRate", () => {
    const b=mission("SelfHealing=yes\nSelfHealing.Amount=2\nSelfHealing.RookieAmount=9\nSelfHealing.RookieMax=.8\nSelfHealing.Max=.5");
    const stock=mission("SelfHealing=yes");
    try {
        stock.damage(10); expect(stock.trace(10)).toEqual([...Array(9).fill(41),42]);
        b.damage(28); expect(b.trace(1)).toEqual([24]);expect(b.trace(9)).toEqual([...Array(8).fill(24),25]);expect(b.trace(12)).toEqual(Array(12).fill(25));
    } finally {b.dispose();stock.dispose();}
});
test("malformed timers are rejected atomically, and equal HP with a different valid countdown hashes differently", () => {
    const b=mission("SelfHealing=yes\nSelfHealing.CombatDelay=5");
    try {
        b.damage(15);b.step(); const unit=b.unit(),trait=unit.traits.get(SelfHealingTrait),original=trait.captureState(),hash=unit.getHash();
        for(const bad of [{...original,cooldownTicks:-1},{...original,combatTicks:2.5},{...original,cooldownTicks:'1'},{...original,version:2}]){
            expect(()=>trait.restoreState(bad)).toThrow();expect(trait.captureState()).toEqual(original);expect(unit.getHash()).toBe(hash);
        }
        trait.restoreState({...original,combatTicks:0});expect(unit.getHash()).not.toBe(hash);
    } finally {b.dispose();}
});

test("nonpositive global RepairRate never turns into free healing, positive type-level rate can override it", () => {
    for(const globalRate of ["0","-1"]){
        const b=mission("SelfHealing=yes",undefined,globalRate);
        const override=mission("SelfHealing=yes\nSelfHealing.Rate=.01",undefined,globalRate);
        try {
            b.damage(40);override.damage(40);
            expect(b.trace(10)).toEqual(Array(10).fill(10));
            expect(override.trace(10)).toEqual([...Array(9).fill(11),12]);
        } finally {b.dispose();override.dispose();}
    }
});
test("legacy world snapshots without a self-heal timer entry load without inventing elapsed time", () => {
    const b=mission("SelfHealing=yes");let cold:ReturnType<typeof mission>|undefined;
    try {
        b.damage(20);b.step(4);
        const save=new Replay();save.unserialize(b.checkpoint());
        for(const o of (save.worldState as any).objects)o.traits=o.traits.filter((t:any)=>t.key!=="self-healing");
        cold=mission("SelfHealing=yes",save);cold.step(b.game.currentTick);
        expect(cold.hp()).toBe(31);
        expect(cold.unit().traits.get(SelfHealingTrait).captureState()).toEqual({version:1,combatTicks:0,cooldownTicks:0});
        expect(cold.trace(1)).toEqual([32]);
    } finally {b.dispose();cold?.dispose();}
});
test("rookie, veteran and elite each get their own allowance and a lost ability cannot continue healing", () => {
    const b=mission("Trainable=yes\nSelfHealing=yes\nSelfHealing.Rate=.001\nSelfHealing.RookieAmount=1\nSelfHealing.RookieMax=30%\nSelfHealing.VeteranAmount=2\nSelfHealing.VeteranMax=40%\nSelfHealing.EliteAmount=3\nSelfHealing.EliteMax=50%");
    const gated=mission("Trainable=yes\nEliteAbilities=SELF_HEAL\nSelfHealing.Rate=.001");
    try {
        b.damage(37); expect(b.trace(4)).toEqual([14,15,15,15]);
        b.unit().veteranTrait.promote(1,b.game); expect(b.trace(4)).toEqual([17,19,20,20]);
        b.unit().veteranTrait.promote(1,b.game); expect(b.trace(4)).toEqual([23,25,25,25]);
        gated.damage(30);gated.unit().veteranTrait.promote(1,gated.game);expect(gated.trace(2)).toEqual([20,20]);
        gated.unit().veteranTrait.promote(1,gated.game);expect(gated.trace(2)).toEqual([21,22]);
        gated.unit().veteranTrait.promoteToRank(0);expect(gated.trace(2)).toEqual([22,22]);
    } finally {b.dispose();gated.dispose();}
});
