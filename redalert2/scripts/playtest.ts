/**
 * TEMPORARY (not for commit): drive the engine in a real browser and report
 * what the player sees, so a match can be smoke-tested without a human.
 *
 * Run from the redalert2 directory:
 *   bun scripts/playtest.ts
 */
import { chromium } from "@playwright/test";

const URL = process.env.PLAYTEST_URL ?? "https://127.0.0.1:4000/";

const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYTEST_CHROME ?? "/usr/bin/chromium",
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});
const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: true,
});

const errors: string[] = [];
const logs: string[] = [];
page.on("console", (message) => {
    const text = message.text();
    logs.push(`[${message.type()}] ${text}`);
    if (message.type() === "error") errors.push(text);
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

console.log(`opening ${URL}`);
await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
await page.waitForTimeout(6000);

const title = await page.title();
console.log(`title: ${title}`);

// What is on screen?
const rootHtml = await page.evaluate(() => {
    const root = document.getElementById("root");
    return root ? root.innerHTML.slice(0, 1200) : "(no #root)";
});
console.log(`#root html (first 1200 chars):\n${rootHtml}\n`);

const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 1500));
console.log(`visible text:\n${bodyText}\n`);

// What does the debug root expose?
const debug = await page.evaluate(() => {
    const root = (window as any).__ra2debug;
    if (!root) return "(no __ra2debug)";
    return Object.keys(root);
});
console.log(`__ra2debug keys: ${JSON.stringify(debug)}\n`);

console.log(`console errors: ${errors.length}`);
for (const error of errors.slice(0, 15)) {
    console.log(`  ERROR ${error}`);
}

const interesting = logs.filter((line) =>
    /\[Game\]|\[Application\]|\[Trigger\]|\[Ares|WebGL|Error|error|Failed/.test(line));
console.log(`\ninteresting console lines (${interesting.length}):`);
for (const line of interesting.slice(0, 40)) {
    console.log(`  ${line.slice(0, 220)}`);
}

await page.screenshot({ path: "/tmp/playtest-menu.png" });
console.log("\nscreenshot: /tmp/playtest-menu.png");

await browser.close();
