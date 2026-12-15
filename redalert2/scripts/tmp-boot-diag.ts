import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";

/** The hash of the development certificate's public key. */
const spki = execFileSync("bash", ["-c",
    "openssl x509 -in certs/server.crt -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64",
], { encoding: "utf8" }).trim();
const browser = await chromium.launch({
    headless: true,
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox", "--ignore-certificate-errors", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ ignoreHTTPSErrors: true });
const logs: string[] = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(process.env.PLAYTEST_URL ?? "https://127.0.0.1:4000/", { waitUntil: "domcontentloaded", timeout: 60_000 });
await page.waitForTimeout(25_000);
console.log("--- errors ---");
console.log(logs.filter((l) => /error|Error|fail|Fail/.test(l)).slice(0, 8).join("\n").slice(0, 2500));
console.log("--- the last logs ---");
console.log(logs.slice(-12).join("\n").slice(0, 1800));
await browser.close();
