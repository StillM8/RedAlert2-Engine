import { expect,test } from "bun:test";
import { startProductionSidebarGame } from "../helpers/SkirmishProductionSidebar";

const names=(r:ReturnType<ReturnType<typeof startProductionSidebarGame>["read"]>)=>r.sidebar.map(i=>i.name);
for(const stock of [true,false]) {
    test("live production cameo tracks limited unit ownership and can buy after release "+stock,()=>{
        const g=startProductionSidebarGame(stock);
        try {
            expect(names(g.read())).toEqual(["EXTRA","SCOUT","WORKER"]);
            g.capture("SCOUT");
            const held=g.read();
            expect(held.subject).toBe("Blue");
            expect(held.available).toEqual(["EXTRA","WORKER"]);
            expect(names(held)).toEqual(held.available);
            expect(g.click("SCOUT")).toBe(false);
            expect(held.credits).toBe(1000);
            g.capture("WORKER");
            const released=g.read();
            expect(released.subject).toBe("Amber");
            expect(released.alternate).toBe("Blue");
            expect(names(released)).toEqual(["EXTRA","SCOUT","WORKER"]);
            expect(released.owners.map(e=>[e.name,e.old,e.owner])).toEqual([
                ["SCOUT","Amber","Blue"],["WORKER","Amber","Blue"],["SCOUT","Blue","Amber"]]);
            expect(g.click("SCOUT")).toBe(true);
            g.until(()=>g.read().produced.length===1);
            const paid=g.read();
            expect(paid.produced[0].name).toBe("SCOUT");
            expect(paid.credits).toBe(900);
            expect(names(paid)).toEqual(["EXTRA","WORKER"]);
            g.attackEnd();
            expect(g.read().victor).toBe(true);
        } finally {g.dispose();}
    });
    test("ordinary mouse click Ctrl is authoritative for paid queue ordering "+stock,()=>{
        const g=startProductionSidebarGame(stock);
        try {
            expect(g.click("WORKER",0,false,true)).toBe(true);g.step();
            expect(g.read().queue.map(e=>[e.name,e.quantity])).toEqual([["WORKER",5]]);
            g.setCtrl(true); // e.g. last keyboard snapshot missed release while focus changed
            expect(g.click("EXTRA",0,false)).toBe(true);g.step();
            expect(g.read().queue.map(e=>[e.name,e.quantity])).toEqual([["WORKER",5],["EXTRA",1]]);
            g.setCtrl(false); // pointer packet is the actual current modifier state
            expect(g.click("SCOUT",0,true)).toBe(true);g.step();
            expect(g.read().queue.map(e=>[e.name,e.quantity])).toEqual([["WORKER",1],["SCOUT",1],["WORKER",4],["EXTRA",1]]);
            g.until(()=>g.read().produced.length>=2);
            expect(g.read().produced.map(o=>o.name)).toEqual(["WORKER","SCOUT"]);
        } finally {g.dispose();}
    });
}

test("touch virtual modifier remains available for ordinary paid queue insertion",()=>{
    const g=startProductionSidebarGame(true);
    try {
        expect(g.click("WORKER",0,false,true)).toBe(true);g.step();
        g.setCtrl(true);
        expect(g.click("EXTRA",0,false,false,true)).toBe(true);g.step();
        expect(g.read().queue.map(e=>[e.name,e.quantity])).toEqual([["WORKER",1],["EXTRA",1],["WORKER",4]]);
    } finally {g.dispose();}
});

test("owner-driven sidebar refresh changes no simulation hashes",()=>{
    const attached=startProductionSidebarGame(false),detached=startProductionSidebarGame(false,false);
    try {
        const hashes=()=>[attached.read().hash,detached.read().hash];
        expect(hashes()[0]).toBe(hashes()[1]);
        for(const g of [attached,detached])g.capture("SCOUT");
        expect(hashes()[0]).toBe(hashes()[1]);
        for(const g of [attached,detached])g.capture("WORKER");
        expect(hashes()[0]).toBe(hashes()[1]);
        for(let tick=0;tick<45;tick++){
            attached.step();detached.step();expect(hashes()[0]).toBe(hashes()[1]);
        }
    } finally {attached.dispose();detached.dispose();}
});
