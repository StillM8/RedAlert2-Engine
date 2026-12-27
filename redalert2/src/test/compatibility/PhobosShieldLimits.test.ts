import { expect, test } from "bun:test";
import { shieldLimitsEncounter } from "@/test/helpers/PhobosShieldLimitsScenario";
import { actor, healing } from "@/test/helpers/PhobosShieldTargetingScenario";

for (const [title, pool, warhead, hp, first, second] of [
    ["cap applies after armor; breaking uses pre-cap overflow", "ReceivedDamage.Maximum=15", "", 30, [1000,15], [990,0]],
    ["minimum can break the shield but cannot manufacture hull overflow", "ReceivedDamage.Minimum=35", "", 30, [1000,0], [960,0]],
    ["override then decimal multiplier, independent of the fraction type filter",
        "ReceivedDamage.Maximum=6", "Shield.AffectTypes=Other\nShield.ReceivedDamage.Maximum=13\nShield.ReceivedDamage.MaxMultiplier=0.5", 30, [1000,24], [1000,18]],
    ["multiplier alone scales a type limit", "ReceivedDamage.Maximum=8", "Shield.ReceivedDamage.MaxMultiplier=1.5", 30, [1000,18], [1000,6]],
    ["minimum override and multiplier floor an otherwise 20-point hit", "ReceivedDamage.Minimum=5", "Shield.ReceivedDamage.Minimum=15\nShield.ReceivedDamage.MinMultiplier=1.5", 30, [1000,8], [976,0]],
    ["cap uses unclamped overflow but does not duplicate pass-through", "ReceivedDamage.Maximum=15\nPassPercent=0.25", "", 30, [990,15], [970,0]],
    ["AbsorbOverDamage suppresses the original residual even at a capped break", "ReceivedDamage.Maximum=15\nAbsorbOverDamage=yes", "", 30, [1000,15], [1000,0]],
    ["clamped zero preserves the normal passthrough", "ReceivedDamage.Maximum=0\nPassPercent=0.5", "", 30, [980,30], [960,30]],
    ["malformed or absent overrides preserve type bounds", "ReceivedDamage.Maximum=13", "Shield.ReceivedDamage.Maximum=bogus", 30, [1000,17], [1000,4]],
    ["unspecified limits retain ordinary behavior", "", "", 30, [1000,10], [980,0]],
] as const) test(title, () => {
    const g=shieldLimitsEncounter(pool,warhead,hp);
    try {
        g.attack();
        const state=()=>[g.target.healthTrait.getHitPoints(),g.target.phobosShieldTrait.getHitPoints()];
        for (const expected of [first,second]) {
            const old=state();
            for(let n=0;n<140 && JSON.stringify(old)===JSON.stringify(state());n++) g.step();
            expect(state()).toEqual([...expected]);
        }
    } finally {g.dispose();}
},20000);

test("a signed per-warhead floor limits an ordinary repair order", () => {
    const g=healing(5,false,"Shield.ReceivedDamage.Minimum=-6");
    try {
        const target=actor(g,"RIDER"), shooter=actor(g,"VAN");
        g.attack(shooter.id,target.id);
        for(let n=0;n<80 && target.phobosShieldTrait.getHitPoints()===5;n++)g.step();
        expect([target.healthTrait.getHitPoints(),target.phobosShieldTrait.getHitPoints()]).toEqual([100,11]);
    }finally{g.dispose();}
},20000);

test("default signed endpoints saturate, products truncate, malformed inverted bounds keep the input", async () => {
    const {clampShieldHit, parseShieldDamageLimit} = await import("@/extensions/phobos/ShieldRules");
    const g=shieldLimitsEncounter("");
    try {
        const rule=g.target.phobosShieldTrait.definition;
        expect(clampShieldHit(4e9,rule,{maxMultiplier:1e299})).toBe(2147483647);
        expect(clampShieldHit(-4e9,rule,{minMultiplier:1e299})).toBe(-2147483648);
        expect(clampShieldHit(-100,rule,{min:-9,minMultiplier:.5})).toBe(-4);
        expect(clampShieldHit(7,rule,{min:20,max:2})).toBe(7);
        expect(parseShieldDamageLimit(4e9)).toBeUndefined();
        expect(parseShieldDamageLimit(3.2)).toBeUndefined();
    }finally{g.dispose();}
});

test("shield clamp can turn a positive hit into shield repair without damaging the hull", () => {
    const g=shieldLimitsEncounter("ReceivedDamage.Maximum=-5","",15);
    try{
        g.attack();for(let n=0;n<100 && g.target.phobosShieldTrait.getHitPoints()===15;n++)g.step();
        expect([g.target.healthTrait.getHitPoints(),g.target.phobosShieldTrait.getHitPoints()]).toEqual([1000,20]);
    }finally{g.dispose();}
},20000);
