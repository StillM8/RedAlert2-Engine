// Independently authored data-only patch; never extracts, writes, or bundles retail assets.
import type { Page } from "@playwright/test";
import { zipBytes } from "../src/test/content/zipFixture";
import { ObjectType } from "../src/engine/type/ObjectType";

const id = "retail-mcv-probe";
const name = "Retail MCV probe";
const strengths: Record<string, number> = { AMCV: 27001, SMCV: 27002 };

export interface Baseline { mode: number; override: string; strengths: Record<string, number> }

export async function installReferenceMod(page: Page): Promise<Baseline> {
    // Collect the actual clean lobby's mode override and unchanged reference values,
    // not assumptions about INI filenames or the user's selected game mode.
    const baseline = await page.evaluate(async (names): Promise<Baseline> => {
        const path = "/src/engine/Engine.ts";
        const { Engine } = await import(path);
        const mode = (window as any).__ra2debug.skirmishLobby.gameOpts.gameMode;
        const override: string = Engine.getMpModes().getById(mode).rulesOverride;
        const modeIni = Engine.getIni(override), rules = Engine.getRules();
        return { mode, override, strengths: Object.fromEntries(names.map(n => [
            n, modeIni?.getSection(n)?.getNumber("Strength", rules.getSection(n)?.getNumber("Strength", -1)) ??
                rules.getSection(n)?.getNumber("Strength", -1),
        ])) };
    }, Object.keys(strengths));
    if (!/^[a-z\d_-]+\.ini$/i.test(baseline.override) ||
        Object.keys(strengths).some(n => !(baseline.strengths[n] > 0) || baseline.strengths[n] === strengths[n])) {
        throw new Error("Missing or already modified clean reference MCV rules: " + JSON.stringify(baseline));
    }
    console.log("clean rules: " + JSON.stringify(baseline));
    const zip = zipBytes({
        "Release/MODCD.INI": `[General]\nID=${id}\nName=${name}\nVersion=1.0\n`,
        ["Release/" + baseline.override.toUpperCase()]: Object.entries(strengths)
            .map(([section, n]) => `[${section}]\nStrength=${n}\n`).join(""),
    });
    await page.evaluate(async bytes => {
        const file = new File([new Uint8Array(bytes)], "mcv-reference-release.zip", { type: "application/zip" });
        // Substitute only the OS picker. Use the actual menu, importer, storage and loader.
        Object.defineProperty(window, "showOpenFilePicker", { configurable: true,
            value: async () => [{ getFile: async () => file }] });
        await (window as any).__ra2debug.mainMenuController.goToScreenBlocking(11);
    }, Array.from(zip));
    await page.waitForFunction(() => {
        const controller = (window as any).__ra2debug.mainMenuController;
        const screen = controller.getCurrentScreen();
        return screen?.constructor?.name === "ModSelScreen" && controller.mainMenu.sidebarButtonsRawConfigs
            ?.some((b: any) => b.label === screen.strings.get("GUI:ImportMod") && !b.disabled);
    }, undefined, { timeout: 60000 });
    await page.evaluate(async () => {
        const controller = (window as any).__ra2debug.mainMenuController;
        const screen = controller.getCurrentScreen();
        const button = controller.mainMenu.sidebarButtonsRawConfigs
            .find((b: any) => b.label === screen.strings.get("GUI:ImportMod"));
        await button.onClick();
    });
    const item = await page.evaluate((id) => {
        const s = (window as any).__ra2debug.mainMenuController.getCurrentScreen();
        const m = s.availableMods.find((m: any) => m.id === id);
        return m ? { id: m.id, supported: m.supported, profile: m.meta.runtimeProfile, base: m.meta.baseProfile } : null;
    }, id);
    if (!item?.supported || item.profile !== "ra2" || item.base !== "ra2") {
        throw new Error("Ordinary imported mod unavailable with mounted RA2 base: " + JSON.stringify(item));
    }
    console.log("installed mod: " + JSON.stringify(item));
    const row = page.locator(".mod-list .mod-name").filter({ hasText: name }).first();
    await Promise.all([
        page.waitForURL(url => url.searchParams.get("content") === `mod:${id}`, { timeout: 60000 }),
        row.dblclick({ timeout: 15000 }),
    ]);
    return baseline;
}

export async function verifyRestoredReference(page: Page): Promise<void> {
    const active = await page.evaluate(async () => {
        const path = "/src/engine/Engine.ts";
        const { Engine } = await import(path);
        return { mod: Engine.getActiveMod(), profile: Engine.getActiveProfile().id };
    });
    if (active.mod !== id || active.profile !== "ra2") throw new Error("Cold start lost the installed mod: " + JSON.stringify(active));
    console.log("cold restore: " + JSON.stringify(active));
}

export async function verifyReferenceInMatch(page: Page, baseline: Baseline): Promise<void> {
    const observed = await page.evaluate(({ names, vehicle }) => {
        const d = (window as any).__ra2debug;
        const g = d.game;
        return {
            rules: Object.fromEntries(names.map(n => [n, g.rules.getObject(n, vehicle).strength])),
            spawned: g.getWorld().getAllObjects().filter((o: any) => names.includes(o.name) && o.owner && !o.owner.isAi)
                .map((o: any) => ({ name: o.name, strength: o.rules.strength })),
        };
    }, { names: Object.keys(strengths), vehicle: ObjectType.Vehicle });
    if (Object.keys(strengths).some(n => observed.rules[n] !== strengths[n]) ||
        !observed.spawned.length || observed.spawned.some((o: { name: string; strength: number }) => o.strength !== strengths[o.name])) {
        throw new Error("Mod's selected reference rules did not reach a real spawned human MCV: " + JSON.stringify(observed));
    }
    console.log("PASS: real match rules and human MCV use authored override: " + JSON.stringify({ before: baseline.strengths, ...observed }));
}
