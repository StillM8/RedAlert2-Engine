import {describe,expect,test} from "bun:test";
import { AttackTrait } from "@/game/gameobject/trait/AttackTrait";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import {passiveGuardSkirmish as run} from "../helpers/AresPassiveGuardSkirmish";
describe("Ares human unit passive target acquisition",()=>{
    test("Guard can hold fire, area guard can then acquire the same unprovoking target",()=>{
        const s=run("CanPassiveAquire.Guard=no","guard-area");
        expect(s.wasArea).toBe(false);expect(s.initialDamage).toBe(0);
        expect(s.nowArea).toBe(true);expect(s.additionalDamage).toBeGreaterThan(0);
    });
    test("an explicit player's attack remains available while idle acquisition is disabled",()=>{
        const s=run("CanPassiveAquire.Guard=no","attack");
        expect(s.initialDamage).toBe(0); expect(s.additionalDamage).toBeGreaterThan(0);
    });
    test("cloak-specific gate uses capability even before this unit cloaks",()=>{
        const s=run("Cloakable=yes\nCanPassiveAquire.Cloak=no","guard-area");
        expect(s.initialDamage).toBe(0);expect(s.additionalDamage).toBeGreaterThan(0);
        expect(run("CanPassiveAquire.Cloak=no").initialDamage).toBeGreaterThan(0);
    });
    test("unmodified normal guard, buildings and DefaultToGuardArea are not suppressed",()=>{
        expect(run("").initialDamage).toBeGreaterThan(0);
        expect(run("CanPassiveAquire.Guard=no","none",true).initialDamage).toBeGreaterThan(0);
        expect(run("CanPassiveAquire.Guard=no\nDefaultToGuardArea=yes").initialDamage).toBeGreaterThan(0);
    });
    test("AI, ongoing orders and veteran cloak have distinct hold-fire behavior",()=>{
        const vehicle=(isAi:boolean,hasTask:boolean,cloak:boolean)=>({
            rules:{aresUnit:{passiveAcquire:{guard:true,cloak:false}}},
            isUnit:()=>true,owner:{isCombatant:()=>true,isAi},guardMode:false,
            unitOrderTrait:{hasTasks:()=>hasTask},
            veteranTrait:{hasVeteranAbility:(v:VeteranAbility)=>v===VeteranAbility.CLOAK && cloak},
        });
        const gate=(v:object)=>AttackTrait.prototype.canAresPassivelyAcquire(v);
        expect(gate(vehicle(false,false,true))).toBe(false);
        expect(gate(vehicle(true,false,true))).toBe(true);
        expect(gate(vehicle(false,true,true))).toBe(true);
        expect(gate(vehicle(false,false,false))).toBe(true);
    });
    test("the base CanPassiveAquire=no switch still disables area guard autonomous acquisition",()=>{
        const s=run("CanPassiveAquire=no\nCanPassiveAquire.Guard=yes","guard-area");
        expect(s.nowArea).toBe(true);expect(s.initialDamage+s.additionalDamage).toBe(0);
    });
});
