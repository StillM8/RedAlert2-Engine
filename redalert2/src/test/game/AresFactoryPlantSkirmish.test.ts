import {expect,test} from "bun:test";
import {factoryPlantSkirmish as run} from "../helpers/AresFactoryPlantSkirmish";
test("a real local factory plant gives the default bonus, agrees with tooltip, actual spend, spawned unit and enemy-owned plant",()=>{
    const r=run();
    expect(r.initialQuote).toBe(120);
    expect(r.initialTooltip).toBe("SCOUT\n$120");
    expect(r.firstPrice).toBe(120);
    expect(r.paid).toBe(120);
    expect(r.purchaseValues).toEqual([120]);
    expect(r.produced).toBe(1);
    expect(r.queueEmpty).toBe(true);
    expect(r.otherCategoryQuotes).toEqual([500,750,800,900]);
    expect(r.enemyQuote).toBe(120);
});
test("the documented per-type multiplier weakens, nullifies or reverses the reduction",()=>{
    for(const [mult,price] of [["0.5",160],["0",200],["-1",280]] as const) {
        const r=run(mult);
        expect([r.initialQuote,r.firstPrice,r.paid,r.purchaseValues[0]]).toEqual([price,price,price,price]);
    }
});
test("another player's plant alone provides no local discount or surcharge",()=>{
    const r=run("-1",0);
    expect(r.initialQuote).toBe(200); expect(r.firstPrice).toBe(200);
    expect(r.paid).toBe(200);expect(r.enemyQuote).toBe(280);
});
test("multiple plants multiply their category bonuses before applying a per-type multiplier",()=>{
    const r=run("0.5",2);
    expect(r.firstPrice).toBe(136);
    expect(r.paid).toBe(136);
    expect(r.purchaseValues).toEqual([136]);
});
test("selling a plant removes the price reduction for later orders, never for an already priced ticket",()=>{
    const r=run(undefined,1,"repeat");
    expect(r.firstPrice).toBe(120);
    expect(r.laterQuote).toBe(200);
    expect(r.laterTooltip).toBe("SCOUT\n$200");
    expect(r.separatePrices).toEqual([120,200]);
    expect(r.restoredPrices).toEqual([120,200]);
    expect(r.paid).toBe(320);
    expect(r.purchaseValues).toEqual([120,200]);
    expect(r.produced).toBe(2);
});
test("bonus keys without FactoryPlant=yes do not turn a structure into a cost provider",()=>{
    const r=run("0.5",1,"single","FactoryPlant=no");
    expect(r.initialQuote).toBe(200);expect(r.paid).toBe(200);
});

test("a completed building carries the price paid even when its plant was sold before placement",()=>{
    const r=run(undefined,1,"sell","FactoryPlant=yes","TECHLAB");
    expect(r.initialQuote).toBe(800);
    expect(r.firstPrice).toBe(800);
    expect(r.laterQuote).toBe(1000);
    expect(r.produced).toBe(1);
    expect(r.purchaseValues).toEqual([800]);
    expect(r.paid).toBe(800);
    expect(r.refundOnProduced).toBe(400);
    expect(r.queueEmpty).toBe(true);
});
test("a sufficiently large multiplier can produce a free object without charging negative credits",()=>{
    const r=run("10");
    expect(r.firstPrice).toBe(0);
    expect(r.paid).toBe(0);
    expect(r.purchaseValues).toEqual([0]);
    expect(r.produced).toBe(1);
});

test("capturing the enemy plant via a normal engineer order transfers the bonus to the new owner's next product",()=>{
    const r=run(undefined,0,"capture");
    expect(r.initialQuote).toBe(200);
    expect(r.enemyQuote).toBe(120);
    expect(r.finalEnemyQuote).toBe(200);
    expect(r.laterQuote).toBe(120);
    expect(r.paid).toBe(120);
    expect(r.purchaseValues).toEqual([120]);
});
