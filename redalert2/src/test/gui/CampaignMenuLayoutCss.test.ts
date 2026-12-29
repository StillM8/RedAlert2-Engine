import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../../public/css/main-legacy.css", import.meta.url), "utf8");
function rule(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const body = css.match(new RegExp(escaped + "\\s*\\{([^}]+)\\}"))?.[1];
    expect(body).toBeDefined();
    return body ?? "";
}

test("campaign form takes the same 632px width as other main-menu forms", () => {
    // HtmlView itself intentionally has zero size; the form's CSS owns the
    // visible content width, independently of any owner-provided text.
    const common = css.match(/((?:#ra2web-root\s+\.[\w-]+\s*,\s*)+#ra2web-root\s+\.[\w-]+)\s*\{\s*width:\s*632px;\s*\}/)?.[1];
    expect(common).toContain("#ra2web-root .campaign-selection-form");
    expect(common).toContain("#ra2web-root .mod-sel-form");
    const form = rule("#ra2web-root .campaign-selection-form");
    expect(form).toMatch(/box-sizing:\s*border-box/);
    expect(form).toMatch(/height:\s*568px/);
    expect(form).toMatch(/overflow:\s*auto/);
});

test("campaign list and details can independently scroll without clipping labels or shrinking controls", () => {
    const list = rule("#ra2web-root .campaign-selection-form .campaign-selection-list");
    expect(list).toMatch(/max-height:\s*200px/);
    expect(list).toMatch(/overflow-y:\s*auto/);
    expect(list).toMatch(/touch-action:\s*pan-y/);
    const row = rule("#ra2web-root .campaign-selection-form .campaign-selection-list .list-item");
    expect(row).toMatch(/white-space:\s*normal/);
    expect(row).toMatch(/overflow-wrap:\s*anywhere/);
    const detail = rule("#ra2web-root .campaign-selection-form .campaign-selection-details > div");
    expect(detail).toMatch(/overflow-y:\s*auto/);
    expect(detail).toMatch(/overflow-wrap:\s*anywhere/);
    expect(detail).toMatch(/touch-action:\s*pan-y/);
    const labels = rule("#ra2web-root .campaign-selection-form .campaign-selection-details > label");
    // Later display rules are separate; the first shared rule establishes the
    // controls cannot shrink as long descriptive text is laid out.
    expect(labels).toMatch(/flex:\s*0\s+0\s+auto/);
    const button = rule("#ra2web-root .campaign-selection-form .campaign-selection-details > button");
    expect(button).toMatch(/min-height:\s*30px/);
});

test("mission briefing uses readable authored text and an accessible focusable detail scroller", () => {
    const title = rule("#ra2web-root .campaign-selection-form .campaign-mission-briefing-title");
    expect(title).toMatch(/font-size:\s*inherit/);
    expect(title).toMatch(/font-weight:\s*bold/);
    const text = rule("#ra2web-root .campaign-selection-form .campaign-mission-briefing-text");
    expect(text).toMatch(/white-space:\s*pre-wrap/);
    expect(text).toMatch(/overflow-wrap:\s*anywhere/);
    const focus = rule('#ra2web-root .campaign-selection-form .campaign-selection-details > div[tabindex="0"]:focus-visible');
    expect(focus).toMatch(/outline:\s*2px\s+solid\s+yellow/);
    expect(focus).toMatch(/outline-offset:\s*-2px/);
    const detail = rule("#ra2web-root .campaign-selection-form .campaign-selection-details > div");
    expect(detail).toMatch(/overflow-y:\s*auto/);
    expect(detail).toMatch(/touch-action:\s*pan-y/);
});
