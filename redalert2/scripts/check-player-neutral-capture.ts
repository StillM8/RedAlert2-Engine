import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/player-neutral-capture.browser.ts"],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!bundle.success)throw Error(bundle.logs.map(e=>e.message).join("\n"));
const js=await bundle.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
let paired=0;
try{
    async function fresh(mode:string){
        const page=await browser.newPage({serviceWorkers:"block"});page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});await page.routeWebSocket("**/*",r=>{requests.push("websocket");r.close();});
        await page.setContent("<title>Neutral capture checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:js});
        const click=(label:string)=>page.getByRole("button",{name:label,exact:true}).click({timeout:45000}),
            read=async()=>JSON.parse(await page.locator("output").textContent()||"null"),
            tick=async(n:number)=>{await click("Tick "+n);return await read();};
        await click(mode);return {page,click,read,tick,save:page.getByRole("textbox",{name:"Saved battle"})};
    }
    for(const mode of ["West","South"])for(const tick of [1,2,8,30,35]){
        const a=await fresh(mode);await a.click("Order engineer to capture");const pending=(await a.tick(tick)).at(-1);
        assert.equal(pending.order,"player-neutral-capture");assert.equal(pending.parent,true);assert.equal(pending.inside,true);
        assert.deepEqual(pending.last,(tick===35||(mode==="South"&&tick===30))?{rx:24,ry:22}:null);assert.equal(pending.owner,"@@NEUTRAL@@");assert.equal(pending.origin,"Civilian");
        assert.equal(pending.hp,200);assert.equal(pending.owned,true);assert.equal(pending.formerOwned,true);assert.equal(pending.newOwned,false);
        assert.equal(pending.captures,0);assert.deepEqual(pending.plans,[]);
        if(tick!==1){assert.ok(pending.waypoint>=0);assert.ok(pending.reservations.every((i:number)=>i>=0));}
        await a.click("Save battle");const saved=await a.save.inputValue(),middle=await a.tick(50),done=middle.at(-1);
        assert.equal(done.hp,200);assert.equal(done.credits,10);assert.equal(done.present,false);assert.equal(done.owned,false);
        assert.equal(done.actorLimbo,false);assert.equal(done.occupied,false);assert.equal(done.origin,"Civilian");
        assert.equal(done.formerOwned,false);assert.equal(done.newOwned,true);assert.equal(done.owner,"Lead");assert.equal(done.captures,1);assert.deepEqual(done.plans,[]);
        assert.equal(middle.find((v:any)=>!v.present).tick,40);
        const tail=await a.tick(100);assert.equal(tail.at(-1).owner,"Lead");assert.equal(tail.at(-1).captures,1);await a.page.close();
        const c=await fresh(mode);await c.save.fill(saved);await c.click("Load battle");const load=await c.read();
        assert.equal(load.redraws,0);assert.deepEqual(load.entries,[]);assert.deepEqual(load.captures,[]);assert.deepEqual(load.view,pending);assert.deepEqual(load.repeat,pending);
        assert.deepEqual(await c.tick(50),middle);assert.deepEqual(await c.tick(100),tail);paired+=middle.length+tail.length;await c.page.close();
        console.log("PASS",mode,tick,"owner",done.owner,"origin",done.origin,"capture count",done.captures,"paired ticks",middle.length+tail.length);
    }
    const guard=await fresh("West"),r=await guard.page.evaluate(()=>(window as any).neutralGrinderBoundary());await guard.page.close();
    assert.equal(r.grinding,true);assert.equal(r.ordinary,"player-neutral-capture");assert.equal(r.pending.order,"unclassified-task");assert.match(r.coldError,/neutral grinder/);
    assert.deepEqual(r.results.map((v:any)=>v.variant),["honest","wallet","forged","dual omission"]);
    for(const v of r.results){assert.match(v.msg,/neutral grinder/);assert.equal(v.unmodified,true);assert.equal(v.credits,10);}
    assert.equal(r.consumedAt,40);assert.equal(r.captures.length,1);assert.equal(r.done.owner,"Lead");assert.equal(r.done.origin,"Civilian");assert.equal(r.done.credits,10);assert.equal(r.settledDraws,0);assert.ok(r.settledSame);
    console.log("PASS neutral grinder four transactional refusals; actual capture t40, settled restore unchanged");
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"10 fresh paired neutral capture replays, continuation ticks",paired,"no page errors or network");
}finally{await browser.close();}
