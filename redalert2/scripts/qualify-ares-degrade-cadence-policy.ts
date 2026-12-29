import assert from "node:assert/strict";
import {chromium} from "playwright";

const origin="http://127.0.0.1:4000", pageUrl=origin+"/ares-degrade";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-degrade-cadence-policy.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success) throw Error(bundle.logs.map(l=>l.message).join("\n"));
const code=await bundle.outputs[0].text(), browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const ctx=await browser.newContext({serviceWorkers:"block"}), errors:string[]=[];
    await ctx.route("**/*",r=>{
        const url=r.request().url();
        if(url===pageUrl) return r.fulfill({contentType:"text/html",body:'<!DOCTYPE html><script type="module" src="/bundle.js"></script>'});
        if(url===origin+"/bundle.js") return r.fulfill({contentType:"text/javascript",body:code});
        errors.push(url);return r.abort();
    });
    await ctx.routeWebSocket("**/*",r=>{errors.push(r.url());r.close();});
    const pg=await ctx.newPage();pg.on("pageerror",e=>errors.push(e.message));pg.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await pg.goto(pageUrl);await pg.waitForFunction(()=>typeof (window as any).aresDegradeCases==="function");
    const {skirmish:s,mission:m}=await pg.evaluate(()=>(window as any).aresDegradeCases());
    assert.equal(Object.keys(s).length,18);assert.equal(Object.keys(m).length,4);
    const events=(r:any,n:string)=>r.damage.filter((e:any)=>e.name===n), hp=(r:any,n:string)=>r.final.subjects[n].hp;
    for(const [key,ticks] of Object.entries({"18":[17,35,53,71,89],"36":[35,71,107],"29":[28,57,86,115],"900":[899,1799],legacy:[14,29,44,59,74],explicit15:[14,29,44,59,74]})){
        const r=s[key];assert.deepEqual([r.initial.blue.low,r.initial.amber.low],[true,false]);
        assert.deepEqual(events(r,"Blue:ZERO").map((e:any)=>e.tick),ticks);
        assert.deepEqual([hp(r,"Blue:ZERO"),hp(r,"Amber:ZERO")],[100-9*ticks.length,100]);
        assert.deepEqual(r.deaths,[]);
    }
    assert.deepEqual(s.legacy,s.explicit15);assert.deepEqual(s.speed4.damage,s.speed5.damage);
    assert.deepEqual(events(s.speed4,"Blue:ZERO").map((e:any)=>e.tick),[17,35,53,71,89]);
    for(const [key,ticks] of Object.entries({paid18:[17,35,53,71,161,179,197],paid36:[35,71,179],paidOff:[]})){
        const r=s[key],p=r.recovery;assert.deepEqual([p.bankBefore,p.available,p.ready,p.placed,p.queueSize,p.sellRefund,p.afterSale.tick],[2000,true,84,85,0,50,146]);
        assert.deepEqual([p.normal.blue.power,p.normal.blue.drain,p.normal.blue.low,p.normal.blue.credits],[1000,500,false,1900]);
        assert.deepEqual([p.afterSale.blue.power,p.afterSale.blue.drain,p.afterSale.blue.low,p.afterSale.blue.credits],[0,500,true,1950]);
        assert.deepEqual(events(r,"Blue:WATCH").map((e:any)=>e.tick),ticks);
        assert.equal(p.normal.subjects["Blue:WATCH"].hp,p.afterNormal.subjects["Blue:WATCH"].hp);
        assert.deepEqual([p.afterLow.tick,p.afterLow.subjects["Blue:WATCH"].hp],[206,1000-7*ticks.length]);
    }
    for(const [key,hps] of Object.entries({default:[55,55],yes:[55,55],blueOff:[100,55],amberOff:[55,100],bothOff:[100,100],mpHouse:[55,100]})){
        const r=s[key];assert.deepEqual([r.initial.blue.low,r.initial.amber.low],[true,true]);
        assert.deepEqual([hp(r,"Blue:ZERO"),hp(r,"Amber:ZERO")],hps);assert.deepEqual(r.defeats,[]);
    }
    assert.deepEqual(s.mpHouse.mpHouseProof,{campaign:false,parsed:[{name:"Blue",country:"Indigo",degrades:"no"},{name:"Amber",country:"Ochre",degrades:"yes"}],playerMapHouse:[null,null]});
    assert.deepEqual([s.sole.initial.blue.owned,s.sole.final.blue.owned,s.sole.final.tick,hp(s.sole,"Blue:FRAIL"),s.sole.final.blue.defeated],[["FRAIL"],["FRAIL"],120,45,false]);
    assert.deepEqual([s.sole.damage,s.sole.deaths,s.sole.defeats],[[],[],[]]);
    for(const [key,hps] of Object.entries({soloDefault:[72,72,72],soloOverride:[72,100,100],soloOptOut:[100,72,72],soloDisabled:[100,100,100]})){
        const r=m[key];assert.deepEqual([r.actualCampaign,r.actualSoloCampaign,r.mapCampaign,r.localHouse,r.tick],[true,true,true,"Lead",60]);
        for(const [i,house] of ["Lead","District","Guard"].entries()){
            const pre=r.before[house],post=r.after[house];
            assert.deepEqual([pre.house,pre.mapHouse,pre.houseIndex,pre.country,pre.mapCountry,pre.owned,pre.power,pre.drain,pre.low,pre.hp],[house,house,i,i===2?"Ochre":"Indigo",i===2?"Ochre":"Indigo",["DEPOT","WATCH"],0,100,true,100]);
            assert.deepEqual([post.hp,post.alive,post.defeated],[hps[i],true,false]);
            assert.deepEqual(r.damage.filter((e:any)=>e.house===house).map((e:any)=>[e.tick,e.amount,e.source]),hps[i]===100?[]:[14,29,44,59].map(t=>[t,7,null]));
        }
        assert.deepEqual(r.deaths,[]);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"18 actual authored skirmish worlds and 4 solo campaign worlds; cadence, paid restoration/sale, Country and House precedence; zero unexpected requests, sockets or page errors");
} finally { await browser.close(); }
