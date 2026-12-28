import { expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";

test("import prompt download arrow resolves relative to the emitted legacy stylesheet", () => {
    const app = new URL("../../../", import.meta.url);
    const stylesheet = "/css/main-legacy.css";
    expect(readFileSync(new URL("index.html", app), "utf8")).toContain(`href="${stylesheet}"`);
    const css = readFileSync(new URL(`public${stylesheet}`, app), "utf8");
    const url = css.match(/#ra2web-root \.game-res-box\.message-box \.message-box-content \.drop-container\s*\{[^}]*background-image:\s*url\(([^)]+)\)/)?.[1];
    expect(url).toBeDefined();
    for (const prefix of ["", "/engine"]) {
        const resolved = new URL(url!, `https://engine.invalid${prefix}${stylesheet}`);
        expect(resolved.pathname).toBe(`${prefix}/res/img/download-arrow.png`);
    }
    expect(statSync(new URL("public/res/img/download-arrow.png", app)).isFile()).toBe(true);
});
