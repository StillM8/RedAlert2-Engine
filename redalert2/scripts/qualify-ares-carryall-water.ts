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
        if (u.pathname === "/__ares_carryall_water") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares carryall water orders</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_carryall_water");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {carryallSkirmish:run}=await load("/src/test/helpers/AresCarryallSkirmish.ts");
        const {OrderType}=await load("/src/game/order/OrderType.ts");
        const {ZoneType}=await load("/src/game/gameobject/unit/ZoneType.ts");
        const cases=[];
        for(const type of ["dry","ship","denied"]) {
            const ship=type!=="dry", waterCells=ship?["22,22","24,22"]:["24,22"];
            const s=run("",type==="denied"?"Carryall.Allowed=no":"","Blue",waterCells,ship?"SKIFF":"VAN");
            try {
                const water=s.game.map.tiles.getByMapCoords(24,22);
                let landed=false;
                s.api.orderUnits([s.carrier.id],OrderType.Move,24,22);
                for(let i=0;i<350;i++) {s.step();if(s.carrier.tile===water && s.carrier.zone!==ZoneType.Air)landed=true;}
                s.pickup();s.until(()=>!!s.carrier.carryallTrait.cargo);
                const picked=s.carrier.carryallTrait.cargo?.id===s.cargo.id;
                s.deliver(24,22); for(let i=0;i<150;i++)s.step();
                const retained=s.carrier.carryallTrait.cargo?.id===s.cargo.id;
                const ids=[s.carrier.id,s.cargo.id];
                if(picked){s.deliver(24,24); for(let i=0;i<250;i++)s.step();}
                cases.push({water:s.game.map.getTileZone(water)===ZoneType.Water,landed,picked,retained,
                    carrierPresent:s.game.world.hasObjectId(ids[0]),cargoPresent:s.game.world.hasObjectId(ids[1]),
                    delivered:s.cargo.isSpawned && s.cargo.tile.rx===24&&s.cargo.tile.ry===24});
            } finally{s.close();}
        }
        return cases;
    });
    const common={water:true,landed:false};
    assert.deepEqual(observed,[
        {...common,picked:true,retained:true,carrierPresent:true,cargoPresent:true,delivered:true},
        {...common,picked:true,retained:true,carrierPresent:false,cargoPresent:false,delivered:false},
        {...common,picked:false,retained:false,carrierPresent:true,cargoPresent:true,delivered:false},
    ]);
    assert.deepEqual(errors,[]);
    console.log("PASS: Three authored Chromium matches: no untargeted water landing; ground pickup and land release; naval pickup, forbidden water release, dry-ground loss and explicit naval veto.");
} finally {await browser.close();}
