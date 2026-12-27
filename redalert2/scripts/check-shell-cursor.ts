/** No original game data required. RA2_CHROMIUM=/path/to/chromium bun scripts/check-shell-cursor.ts */
import { strict as assert } from "node:assert";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const build = await Bun.build({ entrypoints: [fileURLToPath(new URL("fixtures/shell-cursor.browser.ts", import.meta.url))],
    target: "browser", format: "esm", define: {"process.env.NODE_ENV": JSON.stringify("production")} });
if (!build.success) throw new Error(build.logs.join("\n"));
const js = await build.outputs[0].text();
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined, args: ["--no-sandbox","--disable-dev-shm-usage","--mute-audio"] });
try {
    const page = await browser.newPage(); const errors: string[] = [], requests: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route(/^https?:/, route => { requests.push(route.request().url()); return route.abort(); });
    await page.setContent("<body></body>");
    await page.addScriptTag({type:"module", content:js});
    await page.waitForFunction(() => typeof (window as any).inspectCursorBoot === "function", null, { timeout: 7000 });
    const values = await page.evaluate(async () => {
        const observe = (window as any).inspectCursorBoot;
        return [await observe(0), await observe(1), await observe(2)];
    });
    assert.deepEqual(values,[{ attempts:1, navigate:1, errors:0, css:1, cursorPixel:[32,24,40,255] },
        { attempts:2, navigate:1, errors:0, css:1, cursorPixel:[32,24,40,255] },
        { attempts:2, navigate:0, errors:1, css:0, cursorPixel:null }]);
    const icons = await page.evaluate(()=>(window as any).inspectIconSlots());
    assert.deepEqual(icons, {width:288,height:24,first:[0,0,0,0],downArrow:[51,87,93,255],last:[0,0,0,0],cleared:true});
    assert.deepEqual(errors,[]); assert.deepEqual(requests,[]);
    console.log(JSON.stringify({ chromium:browser.version(), values, icons, pageErrors:errors.length, networkRequests:requests.length }));
} finally { await browser.close(); }
