// Authored skirmishes through GameFactory, actual starting objects and serialized
// Sell action for the predeployed yard. No original assets or remote services.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["127.0.0.1","localhost","[::1]"].includes(url.hostname)) throw Error("Require a local game server");
const browser = await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined});
try {
    const context = await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    const errors: string[] = [];
    await context.route("**/*", route => {
        const u = new URL(route.request().url());
        if (u.origin !== url.origin) {errors.push(u.origin); return route.abort();}
        if (u.pathname === "/__ares_cloning") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares cloning</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_cloning");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {cloningSkirmish:run}=await load("/src/test/helpers/AresCloningSkirmish.ts");
        return ["inf-default","inf-veto","inf-explicit","vat-substitute","inf-wrong","missing-substitute","vehicle-default","vehicle-explicit","blocked","capture","only-vat","restore","restore-armed","vat-rally-veteran","vat-rally-rookie","vat-rally-substitute","explicit-rank-control","custom-blocked","custom-one-exit"].map(mode=>run(mode));
    });
    const [ordinary,veto,explicit,vatOverride,wrong,missing,vehicle,vehicleExplicit,blocked,capture,onlyVat,restored,armed]=observed;
    const paid={name:"SCOUT",source:"DEPOT",spawned:true,free:false};
    const free=(source:string,name="SCOUT")=>({name,source,spawned:true,free:true});
    const check=(r:any,deliveries:any[])=>{
        assert.equal(r.visible,true);assert.equal(r.queued,1);
        assert.equal(r.paid,100);assert.equal(r.remaining,0);assert.equal(r.unitsBuilt,1);
        assert.deepEqual(r.deliveries,deliveries);
    };
    check(ordinary,[paid,free("VAT")]);check(veto,[paid]);
    check(explicit,[paid,free("CUSTOM","ALTINF")]);check(vatOverride,[paid,free("VAT","ALTINF")]);
    check(wrong,[paid]);check(missing,[paid]);
    check(vehicle,[paid,free("FIELD")]);
    check(vehicleExplicit,[paid,free("NAVALCLONE"),free("CUSTOM")]);
    check(blocked,[paid]);
    assert.equal(capture.captured,"Amber");check(capture.blue,[paid]);check(capture.amber,[paid,free("CUSTOM")]);
    assert.equal(onlyVat.visible,false);assert.equal(onlyVat.queued,0);assert.equal(onlyVat.paid,0);assert.deepEqual(onlyVat.deliveries,[]);
    check(restored,[paid,free("CUSTOM","ALTINF")]);
    check(restored.recovered.restored,[paid,free("CUSTOM","ALTINF")]);
    assert.ok(restored.parked.paid>0&&restored.parked.paid<100);
    assert.ok(restored.recovered.restored.displaced.paid>restored.parked.paid);
    assert.deepEqual(restored.recovered.restored.recovered,restored.parked);
    const cold=armed.recovered.restored;
    check(armed,[paid,free("CUSTOM","ALTINF")]);check(cold,[paid,free("CUSTOM","ALTINF")]);
    assert.ok(armed.parked.paid>0&&armed.parked.paid<100);assert.ok(cold.displaced.paid>armed.parked.paid);
    assert.deepEqual(cold.recovered,armed.parked);assert.equal(cold.worldDisplaced.tick,armed.worldAt.tick+7);assert.deepEqual(cold.worldRestored,armed.worldAt);
    assert.deepEqual(cold.battle,armed.battle);
    const battle=armed.battle;assert.equal(battle.afterCredits,battle.beforeCredits);assert.equal(battle.paidValue,100);
    const paidOrigins=battle.origins.filter((s:any)=>s.unit==="SCOUT"),cloneOrigins=battle.origins.filter((s:any)=>s.unit==="ALTINF");
    assert.ok(paidOrigins.length>=6&&cloneOrigins.length>=6);assert.equal(battle.hp,10000-paidOrigins.length-2*cloneOrigins.length);
    const offsets=[[18,10,4],[45,-75,14],[-8,31,26],[30,-50,-10],[0,99,50]];
    for(const [origins,base,weapon] of [[paidOrigins,[64,48,28],"PaidProbe"],[cloneOrigins,[78,-20,71],"CloneProbe"]] as const){
        const [f,l,h]=base;assert.ok(origins.every((s:any)=>s.weapon===weapon));assert.equal(new Set(origins.slice(0,5).map((s:any)=>s.origin.join(","))).size,5);
        for(const [i,s] of origins.entries()){
            const [af,al,ah]=offsets[i%5],angle=Math.floor(s.facing)*Math.PI/180;
            const expected=[s.source[0]+(l+al)*Math.cos(angle)-(f+af)*Math.sin(angle),s.source[1]+h+ah,s.source[2]-((l+al)*Math.sin(angle)+(f+af)*Math.cos(angle))];
            for(let axis=0;axis<3;axis++)assert(Math.abs(s.origin[axis]-expected[axis])<0.75);
        }
        assert.deepEqual(origins.slice(1).map((s:any,i:number)=>s.tick-origins[i].tick),Array(origins.length-1).fill(12));
    }
    console.log("PASS mixed paid original/ClonedAs alternate FLH cold",JSON.stringify({parked:armed.parked,worldAt:armed.worldAt,displaced:cold.worldDisplaced,restored:cold.worldRestored,paid:armed.paid,deliveries:armed.deliveries,paidValue:battle.paidValue,cloneValue:battle.cloneValue,paidOrigins,cloneOrigins,hp:battle.hp,hash:battle.hash,exactColdBattle:true}));
    const [vet,rook,sub,plain]=observed.slice(13);
    for(const [run,name,rank] of [[vet,"SCOUT",[1,1]],[rook,"SCOUT",[0,0]],[sub,"ALTINF",[1,0]]] as const){
        check(run,[paid,free("VAT",name)]);assert.deepEqual(run.rally,[32,25]);
        assert.notDeepEqual(run.start,run.rally);assert.deepEqual(run.end,run.rally);
        assert.deepEqual([run.paidRank,run.cloneRank],rank);
    }
    check(plain,[paid,free("CUSTOM")]);assert.deepEqual(plain.rally,[32,25]);
    assert.deepEqual(plain.start,plain.end);assert.notDeepEqual(plain.end,plain.rally);
    assert.deepEqual([plain.paidRank,plain.cloneRank],[1,0]);
    console.log("PASS vat rally and rank regressions",JSON.stringify([vet,rook,sub,plain].map(r=>({start:r.start,end:r.end,rally:r.rally,paidRank:r.paidRank,cloneRank:r.cloneRank,paid:r.paid}))));
    const [closed,oneExit]=observed.slice(17);
    check(closed,[paid]);assert.deepEqual(closed.positions,[[25,29]]);
    check(oneExit,[paid,free("CUSTOM")]);assert.deepEqual(oneExit.positions,[[25,29],[31,32]]);
    console.log("PASS outlined custom clone source: complete enclosure, single real exit",closed.positions,oneExit.positions);
    assert.deepEqual(errors,[]);
    console.log("PASS: Nineteen Chromium authored cloning skirmishes: paid infantry/land vehicle, legacy and explicit sources, substitute gates, blocked no refund, capture, clone-only exclusion, displaced partial paid checkpoint.");
} finally {await browser.close();}
