import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-promote-spawns.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4229";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountPromoteSpawns==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountPromoteSpawns(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).promoteSpawnsRead());
    const press=async(label:string)=>{await page.getByRole("button",{name:label,exact:true}).click();return read();};
    const step=(ticks:number)=>page.evaluate(t=>(window as any).promoteSpawnsStep(t),ticks);
    const cases:any[]=[];
    const paid=(r:any,count=1)=>{assert.equal(r.credits,880);assert.equal(r.carrier.paid,120);assert.equal(r.carrier.hp,300);
        assert.deepEqual(r.carrier.at,[20,23]);assert.equal(r.queue,"Idle");assert.equal(r.carrier.spawned,true);
        assert.equal(r.births.length,1);assert.equal(r.children.length,count);};
    const rank=(level:number,xp:number,threshold:number,cap=2)=>({level,xp,threshold,normalized:Math.min(cap,level+xp/threshold)});
    const closeTo=(a:number,b:number,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps,`fraction ${a} != ${b}`);
    const primaryCases=[
        ["selected",{include:"yes",ownerModifier:"100%"},true],["native true",{include:"true",ownerModifier:"100%"},true],
        ["native 1",{include:"1",ownerModifier:"100%"},true],["stock",{include:"yes",stock:true,ownerModifier:"100%"},false],
        ["mixed",{include:"yes",npatch:true,ownerModifier:"100%"},false],
        ["stock half Ares owner modifier",{include:"yes",stock:true,ownerModifier:"50%"},false],
        ["mixed half Ares owner modifier",{include:"yes",npatch:true,ownerModifier:"50%"},false],["omitted",{ownerModifier:"100%"},false],
        ["explicit no",{include:"no",ownerModifier:"100%"},false],["not native boolean",{include:"on",ownerModifier:"100%"},false],
        ["without owner credit",{include:"yes"},false],
    ] as const;
    for(const [label,cfg,floor] of primaryCases){
        await mount(cfg);const first=await press("Buy carrier");paid(first);
        assert.deepEqual(first.carrier.rank,rank(0,0,121));assert.deepEqual(first.children[0].rank,rank(0,0,401));
        const id=first.children[0].id;assert.deepEqual(first.stored,[id]);assert.equal(first.children[0].spawned,false);
        const after=await press("Child kill first target");paid(after);assert.equal(after.children[0].id,id);assert.equal(after.children[0].parent,first.carrier.id);
        assert.equal(after.targets[0].destroyed,true);assert.equal(after.kills.length,1);assert.equal(after.kills[0].attacker,id);assert.equal(after.kills[0].linked,true);
        assert.ok(after.shots.some((s:any)=>s.unit==="TESTFLYER"&&s.weapon==="ChildProbe"&&s.air));
        const amount="npatch" in cfg||("ownerModifier" in cfg&&cfg.ownerModifier==="100%")?150:"ownerModifier" in cfg&&cfg.ownerModifier==="50%"?75:0;
        const level=Math.floor(amount/121);assert.deepEqual(after.carrier.rank,rank(level,amount-level*121,121));
        if(floor){assert.equal(after.children[0].rank.level,1);assert.equal(after.children[0].rank.threshold,401);closeTo(after.children[0].rank.xp,29/121*401);closeTo(after.children[0].rank.normalized,after.carrier.rank.normalized,1e-12);}
        else assert.deepEqual(after.children[0].rank,rank(0,150,401));
        assert.equal(after.promotions.length,level?1:0);assert.ok(after.promotions.every((p:any)=>p.id===first.carrier.id));
        cases.push({label,first,after});
    }
    for(const stock of [false,true]){
        await mount({include:"yes",starterVeteran:true,stock});const first=await press("Buy carrier");paid(first);
        assert.deepEqual(first.carrier.rank,rank(1,0,121));assert.deepEqual(first.children[0].rank,rank(stock?0:1,0,401));assert.deepEqual(first.promotions,[]);
        const after=await press("Child kill first target"),stored=await press("Return to carrier");
        assert.deepEqual(after.carrier.rank,first.carrier.rank);assert.deepEqual(after.children[0].rank,rank(stock?0:1,150,401));
        assert.deepEqual(stored.stored,[first.children[0].id]);assert.deepEqual(stored.children[0].rank,after.children[0].rank);assert.deepEqual(stored.promotions,[]);
        cases.push({label:"country starter",stock,first,after,stored});
    }
    {
        await mount({include:"yes",childCost:50,ownerModifier:"50%"});const first=await press("Buy carrier"),after=await press("Child kill first target");paid(after);
        assert.deepEqual(after.carrier.rank,rank(0,75,121));assert.deepEqual(after.children[0].rank,rank(2,48,51));assert.equal(after.children[0].weapon,"EliteChildProbe");
        const stored=await press("Return to carrier"),hit=await press("Hit third target");assert.deepEqual(stored.children[0].rank,after.children[0].rank);
        assert.equal(hit.targets[2].hp,155);assert.equal(hit.children[0].id,first.children[0].id);assert.deepEqual(hit.children[0].rank,after.children[0].rank);
        cases.push({label:"higher child",first,after,stored,hit});
    }
    for(const untrainableParent of [false,true]){
        await mount({include:"yes",starterVeteran:!untrainableParent,parentTrainable:!untrainableParent,childTrainable:untrainableParent,ownerModifier:"100%"});
        const first=await press("Buy carrier"),after=await press("Child kill first target");paid(first);
        if(untrainableParent){assert.equal(first.carrier.rank,null);assert.equal(after.carrier.rank,null);assert.deepEqual(after.children[0].rank,rank(0,150,401));}
        else{assert.equal(first.carrier.rank.level,1);assert.equal(first.children[0].rank,null);assert.equal(after.children[0].rank,null);assert.deepEqual(after.carrier.rank,first.carrier.rank);}
        cases.push({label:"untrainable",untrainableParent,first,after});
    }
    for(const stock of [false,true]){
        await mount({include:"yes",ownerModifier:"100%",stock});const first=await press("Buy carrier"),a=await press("Child kill first target"),stored1=await press("Return to carrier");
        paid(first);const id=first.children[0].id;assert.equal(a.carrier.rank.level,1);assert.deepEqual(stored1.stored,[id]);assert.deepEqual(stored1.children[0].rank,a.children[0].rank);
        const second=await press("Child kill second target");assert.deepEqual(second.carrier.rank,rank(2,8,121));
        assert.deepEqual(second.children[0].rank,stock?rank(0,250,401):rank(2,0,401));assert.deepEqual(second.promotions.map((p:any)=>p.id),[first.carrier.id,first.carrier.id]);
        const stored2=await press("Return to carrier"),hit=await press("Hit third target");assert.deepEqual(stored2.stored,[id]);assert.equal(hit.children[0].id,id);
        assert.equal(hit.targets[2].hp,stock?175:155);assert.equal(hit.credits,880);assert.equal(hit.shots.filter((s:any)=>s.unit==="TESTFLYER").at(-1).weapon,stock?"ChildProbe":"EliteChildProbe");
        cases.push({label:"return/relaunch and elite weapon",stock,first,a,stored1,second,stored2,hit});
        await mount({include:"yes",starterVeteran:true,aa:true,stock});const paidAgain=await press("Buy carrier"),airborne=await press("Launch child");
        paid(paidAgain);assert.equal(airborne.children[0].id,paidAgain.children[0].id);assert.equal(airborne.children[0].air,true);
        await page.getByRole("button",{name:"Enemy intercepts child",exact:true}).click();
        const loss=await page.evaluate(()=>(window as any).promoteSpawnsLoss());assert.equal(loss.old,paidAgain.children[0].id);assert.notEqual(loss.new.children[0].id,loss.old);
        assert.deepEqual(loss.new.stored,[loss.new.children[0].id]);assert.deepEqual(loss.new.children[0].rank,rank(stock?0:1,0,401));
        assert.equal(loss.new.credits,880);assert.ok(loss.new.kills.some((k:any)=>k.id===loss.old&&k.attackerType==="INTERCEPT"));
        const fresh=await press("Child kill first target");assert.equal(fresh.children[0].id,loss.new.children[0].id);
        assert.deepEqual(fresh.children[0].rank,rank(stock?0:1,150,401));assert.deepEqual(fresh.carrier.rank,loss.new.carrier.rank);
        cases.push({label:"actual live loss and regeneration",stock,paidAgain,airborne,loss,fresh});
    }
    {
        await mount({include:"yes",ownerModifier:"50%"});const first=await press("Buy carrier"),after=await press("Child kill first target");paid(after);
        assert.deepEqual(after.carrier.rank,rank(0,75,121));assert.equal(after.children[0].rank.level,0);closeTo(after.children[0].rank.xp,75/121*401);
        closeTo(after.children[0].rank.normalized,after.carrier.rank.normalized,1e-12);assert.deepEqual(after.promotions,[]);
        const stored=await press("Return to carrier"),end=await step(40);assert.deepEqual(end.children[0].rank,stored.children[0].rank);assert.deepEqual(end.kills,after.kills);
        cases.push({label:"same-rank fractional floor",first,after,stored,end});
    }
    {
        await mount({include:"yes",starterVeteran:true,veteranCap:1,ownerModifier:"100%"});const first=await press("Buy carrier"),after=await press("Child kill first target");paid(first);
        assert.deepEqual(first.carrier.rank,rank(1,0,121,1));assert.deepEqual(first.children[0].rank,rank(1,0,401,1));
        assert.deepEqual(after.carrier.rank,first.carrier.rank);assert.deepEqual(after.children[0].rank,first.children[0].rank);assert.equal(after.children[0].weapon,"ChildProbe");
        cases.push({label:"ordinary cap one",first,after});
    }
    for(const [label,cfg] of [["conversion",{conversionTag:true}],["special ability",{specialPromotion:true}]] as const){
        await mount({include:"yes",starterVeteran:true,...cfg});const first=await press("Buy carrier"),after=await press("Child kill first target");paid(first);
        assert.equal(first.carrier.rank.level,1);assert.equal(first.children[0].rank.level,0);assert.deepEqual(after.children[0].rank,rank(0,150,401));assert.equal(after.children[0].id,first.children[0].id);
        cases.push({label,first,after});
    }
    {
        await mount({include:"yes",starterVeteran:true,spawnCount:2});const first=await press("Buy carrier"),hit=await press("Hit third target");
        paid(first,2);assert.deepEqual(first.stored,first.children.map((c:any)=>c.id));assert.equal(new Set(first.stored).size,2);
        assert.ok(first.children.every((c:any)=>c.rank.level===1&&c.rank.xp===0&&c.rank.threshold===401));assert.deepEqual(first.promotions,[]);
        assert.equal(hit.targets[2].hp,175);assert.equal(hit.children.length,2);assert.ok(hit.children.every((c:any)=>first.stored.includes(c.id)&&c.rank.level===1));
        assert.ok(hit.shots.some((s:any)=>s.unit==="TESTFLYER"&&first.stored.includes(s.id)&&s.air));assert.equal(hit.credits,880);
        cases.push({label:"two actual manager children",first,hit});
    }
    const strict=await page.evaluate(()=>(window as any).promoteSpawnsSettled());
    assert.equal(strict.first.children[0].rank.level,1);assert.deepEqual(strict.first.carrier.tasks,[]);assert.deepEqual(strict.first.children[0].tasks,[]);
    assert.ok(strict.restored);assert.deepEqual(strict.coldFirst.children,strict.first.children);assert.deepEqual(strict.coldFirst.stored,strict.first.stored);
    assert.equal(strict.hashes.length,150);assert.ok(strict.hashes.every(([a,b]:number[])=>a===b));assert.ok(strict.same);
    assert.deepEqual(strict.cold.children,strict.hot.children);assert.deepEqual(strict.cold.targets,strict.hot.targets);
    assert.ok(strict.cold.shots.some((s:any)=>s.unit==="TESTFLYER"&&s.rank?.level===1));
    await page.evaluate(()=>(window as any).closePromoteSpawns());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds:cases.length+2,settledHashes:strict.hashes.length,chromium:browser.version(),cases,strict}));
}finally{await browser.close();}
