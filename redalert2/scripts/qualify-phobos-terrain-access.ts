import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-terrain-access.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4240";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external "+u);return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountTerrainAccess==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountTerrainAccess(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).terrainAccessRead());
    const press=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const cursor=(force=false)=>page.evaluate(f=>(window as any).terrainAccessCursor(f),force);
    const path=(n:number)=>page.evaluate(n=>(window as any).terrainAccessPath(n),n);
    const step=(n:number)=>page.evaluate(n=>(window as any).terrainAccessStep(n),n);
    const preview=(paid=true,x=22,y=22)=>page.evaluate(([p,x,y])=>(window as any).terrainAccessPreview(x,y,p),[paid,x,y] as const);
    const trace=(n:number)=>page.evaluate(n=>(window as any).terrainAccessTrace(n),n);
    const state=()=>page.evaluate(()=>(window as any).terrainAccessState());
    const observations:any[]=[];
    for(const [cfg,can] of [[{passable:"yes"},true],[{foot:true,passable:"yes"},true],[{passable:"yes",buildable:"no"},true],
        [{passable:"no",buildable:"yes"},false],[{},false],[{passable:"on"},false],[{passable:"Ycustom"},true],[{npatch:true,passable:"1"},true],
        [{stock:true,passable:"yes"},false],[{stock:true,npatch:true,passable:"yes"},false]] as const){
        const start=await mount(cfg),normal=await cursor(),force=await cursor(true);assert.equal(normal,can?"Move":"AttackRange");assert.equal(force,"AttackRange");
        await press("Click scenery");const moved=await path(180);assert.equal(moved.end.clicks[0].order,can?"Move":"Attack");assert.deepEqual(moved.end.at,can?[22,22]:[19,22]);
        assert.equal(moved.end.terrain.hp,can?300:275);assert.equal(moved.end.terrain.id,start.terrain.id);assert.equal(moved.end.terrain.occupied,true);
        assert.equal(moved.end.terrain.world,true);assert.equal(moved.end.terrain.disposed,false);assert.deepEqual(moved.end.other,start.other);
        if(can)assert.ok(moved.cells.length>2);observations.push({mode:"default click",cfg,normal,force,moved});
    }
    for(const foot of [false,true]){
        await mount({passable:"yes",foot});assert.equal(await cursor(true),"AttackRange");await press("Force fire scenery");
        const result=await step(80);assert.equal(result.clicks[0].order,"ForceAttack");assert.equal(result.terrain.hp,275);assert.deepEqual(result.at,[19,22]);observations.push({mode:"force fire",foot,result});
    }
    for(const stock of [false,true])for(const passable of ["yes","no"])for(const buildable of ["yes","no"]){
        const cfg={stock,passable,buildable},can=!stock&&buildable==="yes";await mount(cfg);await press("Place station");const early=await read();assert.equal(early.wallet,1000);assert.equal(early.terrain.world,true);assert.equal(early.building.length,0);
        await press("Buy station");const paid=await read();assert.equal(paid.wallet,800);assert.equal(paid.queue,"Ready");assert.equal(paid.ticket,200);
        const shown=await preview();assert.equal(shown.can,can);assert.equal((await preview(false)).can,false);await press("Place station");const placed=await read();
        assert.equal(placed.terrain.world,!can);assert.equal(placed.terrain.occupied,!can);assert.equal(placed.terrain.disposed,can);assert.equal(placed.terrain.dead,false);
        assert.equal(placed.wallet,800);assert.deepEqual(placed.scores,paid.scores);assert.deepEqual(placed.other,paid.other);assert.equal(placed.events.filter((e:any)=>e.kind==="destroy").length,0);
        if(can){assert.equal(placed.queue,"Idle");assert.equal(placed.building[0].paid,200);assert.deepEqual(placed.building[0].at,[22,22]);
            assert.deepEqual(placed.events.filter((e:any)=>e.kind==="unspawn").map((e:any)=>e.id),[paid.terrain.id]);}
        else{assert.equal(placed.queue,"Ready");assert.equal(placed.building.length,0);await press("Place clear station");const clear=await read();assert.equal(clear.building[0].paid,200);assert.deepEqual(clear.terrain,paid.terrain);}
        observations.push({mode:"paid placement",cfg,paid,shown,placed});
    }
    await mount({passable:"yes",buildable:"yes"});await press("Move onto scenery");assert.deepEqual((await step(180)).at,[22,22]);await press("Buy station");
    const blockedPaid=await read();assert.equal((await preview()).can,false);await press("Place station");const denied=await read();assert.deepEqual(denied.terrain,blockedPaid.terrain);assert.equal(denied.queue,"Ready");assert.deepEqual(denied.at,[22,22]);
    await press("Return");assert.deepEqual((await step(180)).at,[19,22]);assert.equal((await preview()).can,true);await press("Place station");const occupiedResolved=await read();assert.equal(occupiedResolved.terrain.disposed,true);assert.equal(occupiedResolved.building[0].paid,200);
    observations.push({mode:"occupied terrain refused then paid retry",blockedPaid,denied,occupiedResolved});
    for(const mixed of [false,true]){
        await mount({custom:true,buildable:"yes",mixed});await press("Buy station");const paid=await read(),shown=await preview();assert.equal(shown.can,!mixed);assert.deepEqual(shown.cells.map((c:any)=>[c.rx,c.ry]),[[22,22],[23,22],[22,23]]);
        await press("Place station");const result=await read(),hole=paid.other.find((t:any)=>t.at[0]===23&&t.at[1]===23),second=paid.other.find((t:any)=>t.at[0]===23&&t.at[1]===22);
        assert.deepEqual(result.other.find((o:any)=>o.id===hole.id),hole);
        if(mixed){assert.deepEqual(result.other,paid.other);assert.deepEqual(result.terrain,paid.terrain);assert.equal(result.queue,"Ready");assert.equal(result.building.length,0);}
        else{assert.equal(result.terrain.disposed,true);assert.equal(result.other.find((o:any)=>o.id===second.id),undefined);assert.equal(result.building[0].paid,200);}
        observations.push({mode:"custom foundation",mixed,shown,result});
    }
    for(const extra of [{waterTile:true},{ramp:true},{shortSight:true},{wall:true},{water:true},{outside:true}]){
        await mount({passable:"yes",buildable:"yes",...extra});
        if(extra.waterTile){assert.equal(await cursor(),"NoMove");await press("Click scenery");assert.notDeepEqual((await step(180)).at,[22,22]);}
        if(extra.shortSight){assert.equal(await page.evaluate(()=>(window as any).terrainAccessShrouded()),true);assert.equal(await cursor(),"NoMove");await press("Click scenery");assert.deepEqual((await step(80)).at,[19,22]);}
        await press("Buy station");const paid=await read();
        if(extra.outside){
            assert.equal((await preview(true,30,28)).can,false);await press("Place outside station");assert.deepEqual((await read()).other,paid.other);
            assert.equal((await preview(true,26,24)).can,false);await press("Place blocked rock");const result=await read();
            assert.deepEqual(result.other,paid.other);assert.equal(result.queue,"Ready");assert.equal(result.building.length,0);
            observations.push({mode:"adjacency and unrelated terrain",extra,result});
        }
        else{assert.equal((await preview()).can,false);await press("Place station");const result=await read();assert.deepEqual(result.terrain,paid.terrain);assert.equal(result.queue,"Ready");assert.equal(result.building.length,0);observations.push({mode:"placement exclusion",extra,result});}
    }
    await mount({passable:"yes",noManual:true});assert.equal(await cursor(),"NoMove");await press("Click scenery");const noManual=await step(180);assert.deepEqual(noManual.at,[19,22]);assert.equal(noManual.terrain.hp,300);observations.push({mode:"manual move veto",noManual});
    for(const [buildable,can] of [["on",false],["Tcustom",true],["0",false],["1",true]] as const){
        await mount({npatch:true,buildable});await press("Buy station");assert.equal((await preview()).can,can);await press("Place station");const placed=await read();assert.equal(placed.terrain.disposed,can);assert.equal(placed.building.length,can?1:0);observations.push({mode:"selected build bool",buildable,placed});
    }
    await mount({passable:"yes",buildable:"yes"});await press("Move onto scenery");assert.deepEqual((await step(180)).at,[22,22]);
    await page.evaluate(()=>(window as any).terrainAccessSave("move"));
    const settledMovement=await state();await press("Return");const moveHot=await trace(180);const afterMove=await state();
    await page.evaluate(()=>(window as any).terrainAccessLoad("move"));assert.deepEqual(await state(),settledMovement);
    await press("Return");assert.deepEqual(await trace(180),moveHot);assert.deepEqual(await state(),afterMove);
    await press("Buy station");await press("Place station");const settled=await step(120);assert.equal(settled.building[0].status,"Ready");assert.equal(settled.terrain.disposed,true);
    await page.evaluate(()=>(window as any).terrainAccessSave("placed"));const paidSettled=await state();await press("Move to second scenery");const hot=await trace(100),continuation=await state();
    await page.evaluate(()=>(window as any).terrainAccessLoad("placed"));assert.deepEqual(await state(),paidSettled);
    await press("Move to second scenery");assert.deepEqual(await trace(100),hot);assert.deepEqual(await state(),continuation);
    const worlds=await page.evaluate(()=>(window as any).terrainAccessWorlds());await page.evaluate(()=>(window as any).closeTerrainAccess());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds,strictTicks:280,chromium:browser.version(),observations,settled}));
}finally{await browser.close();}
