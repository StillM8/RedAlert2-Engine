import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IniFile } from "@/data/IniFile";
import { Strings } from "@/data/Strings";
import { parseCampaignIni } from "@/campaign/CampaignIniParser";
import { createCampaignSession } from "@/campaign/CampaignSession";
import { CampaignSelection } from "@/gui/screen/mainMenu/campaign/CampaignSelection";

const title = "Fictional survey chapter";
const detail = "Fictional optional catalog description";
const summary = "Fictional catalog summary";
const full = "Catalog the purple samples in the fictional observation yard.";
const loading = "Keep the fictional specimen labels together.";
const long = "Long fictional briefing <study note> & sample list\n" + "Sample observation ".repeat(120) + "\nLast authored note.";
const labels = {
    "GUI:Campaign": "Campaign",
    "GUI:MissionBriefing": "Mission briefing",
    "GUI:StartGame": "Start",
    "GUI:Difficulty": "Difficulty",
    "GUI:Easy": "Easy",
    "GUI:Normal": "Normal",
    "GUI:Hard": "Hard",
    "GUI:BuildOffAlly": "Allow ally building",
    "STT:CampaignList": "Choose a fictional mission.",
    "FIXTURE:TITLE": title,
    "FIXTURE:DETAIL": detail,
    "FIXTURE:SUMMARY": summary,
    "FIXTURE:FULL": full,
    "FIXTURE:SPACED": ` ${full} `,
    "FIXTURE:LOAD": loading,
    "FIXTURE:LONG": long,
};

function render(mission: string | undefined, options: { duplicates?: boolean; briefingTitle?: string } = {}) {
    const strings = new Strings(labels);
    if (options.briefingTitle !== undefined) strings.setValue("GUI:MissionBriefing", options.briefingTitle);
    const battle = "[Battles]\n1=ALL1\n[ALL1]\nScenario=fiction.map\nCD=0\n" + (options.duplicates
        ? "Description=FIXTURE:FULL\nLongDescription=FIXTURE:FULL\nSummary=FIXTURE:FULL\n"
        : "Description=FIXTURE:TITLE\nLongDescription=FIXTURE:DETAIL\nSummary=FIXTURE:SUMMARY\n");
    const catalog = parseCampaignIni({
        battle: [{ fileName: "battle.ini", ini: new IniFile(battle) }],
        mission: mission === undefined ? [] : [{ fileName: "mission.ini", ini: new IniFile("[fiction.map]\n" + mission) }],
        battleClients: [], mapSelection: [], ui: [],
    }, { strings });
    const session = createCampaignSession(catalog);
    const selected = session.selected!;
    const noop = () => {};
    const html = renderToStaticMarkup(React.createElement(CampaignSelection, {
        campaigns: catalog.campaigns, selected, difficulty: session.difficulty, buildOffAlly: session.buildOffAlly,
        strings, onSelect: noop, onHover: noop, onDifficultyChange: noop, onBuildOffAllyChange: noop, onLaunch: noop,
    }));
    const detailHtml = html.split('class="campaign-selection-details"')[1];
    expect(detailHtml).toBeDefined();
    expect(detailHtml).toContain("Start</button>");
    expect(detailHtml).toContain('value="normal" selected=""');
    return { html, detailHtml, selected, launch: session.createLaunch() };
}

describe("campaign mission briefing presentation", () => {
    test("renders actual resolved full briefing ahead of distinct optional catalog summary, keeping LS fallback subordinate", () => {
        const x = render("Briefing=FIXTURE:FULL\nLSLoadBriefing=FIXTURE:LOAD\n");
        expect(x.selected.mission?.briefing).toEqual({ label: "FIXTURE:FULL", value: full, resolved: true });
        expect(x.selected.mission?.values.LSLoadBriefing).toBe("FIXTURE:LOAD");
        expect(x.launch?.campaign).toBe(x.selected);
        expect(x.detailHtml).toContain('tabindex="0" role="region" aria-label="Mission briefing"');
        expect(x.detailHtml).toContain('<h2 class="campaign-mission-briefing-title">Mission briefing</h2>');
        expect(x.detailHtml).toContain(`<div class="campaign-mission-briefing-text">${full}</div>`);
        expect(x.detailHtml).toContain(detail);
        expect(x.detailHtml).toContain(summary);
        expect(x.detailHtml.indexOf(full)).toBeLessThan(x.detailHtml.indexOf(summary));
        expect(x.detailHtml).not.toContain(loading);
        expect(x.detailHtml).not.toContain("FIXTURE:FULL");
    });

    test("shows existing LSLoadBriefing fallback and a localized data-defined title", () => {
        const x = render("LSLoadBriefing=FIXTURE:LOAD\n", { briefingTitle: "Survey briefing" });
        expect(x.selected.mission?.briefing).toEqual({ label: "FIXTURE:LOAD", value: loading, resolved: true });
        expect(x.detailHtml).toContain('<h2 class="campaign-mission-briefing-title">Survey briefing</h2>');
        expect(x.detailHtml).toContain('aria-label="Survey briefing"');
        expect(x.detailHtml).toContain(`<div class="campaign-mission-briefing-text">${loading}</div>`);
        expect(x.detailHtml).toContain(summary);
        expect(x.detailHtml).not.toContain(full);
    });

    test("keeps the previous detail and controls without a mission briefing, including blank or unresolved references", () => {
        for (const mission of [undefined, "Summary=FIXTURE:SUMMARY\n", "Briefing=\n", "Briefing=NOSTR:   \n", "Briefing=FIXTURE:MISSING\n", "Briefing=FIXTURE:MISSING\nLSLoadBriefing=FIXTURE:LOAD\n"]) {
            const x = render(mission);
            expect(x.detailHtml).toContain(detail);
            expect(x.detailHtml).toContain(summary);
            expect(x.detailHtml).not.toContain("campaign-mission-briefing");
            expect(x.detailHtml).not.toContain('role="region"');
            expect(x.detailHtml).not.toContain('tabindex="0"');
            expect(x.detailHtml).not.toContain("FIXTURE:MISSING");
            expect(x.detailHtml).not.toContain(loading);
        }
    });

    test("does not repeat the identical resolved briefing as optional detail text", () => {
        const x = render("Briefing=FIXTURE:FULL\n", { duplicates: true });
        expect(x.selected.presentation.description).toBe(full);
        expect(x.selected.presentation.longDescription).toBe(full);
        expect(x.selected.presentation.summary).toBe(full);
        expect(x.detailHtml.split(full)).toHaveLength(2);
        expect(x.detailHtml).toContain(`<div class="campaign-mission-briefing-text">${full}</div>`);
    });

    test("preserves distinct authored boundary whitespace in optional summaries", () => {
        const x = render("Briefing=FIXTURE:FULL\nSummary=FIXTURE:SPACED\n");
        expect(x.selected.mission?.briefing?.value).toBe(full);
        expect(x.selected.presentation.summary).toBe(` ${full} `);
        expect(x.detailHtml).toContain(`<div class="campaign-mission-briefing-text">${full}</div>`);
        expect(x.detailHtml).toContain(`<div> ${full} </div>`);
    });

    test("retains long authored line breaks and displays text rather than markup in the focusable scroller", () => {
        const x = render("Briefing=FIXTURE:LONG\n");
        expect(x.selected.mission?.briefing?.value).toBe(long);
        expect(x.detailHtml).toContain("Long fictional briefing &lt;study note&gt; &amp; sample list\n");
        expect(x.detailHtml).toContain("Sample observation ".repeat(120));
        expect(x.detailHtml).toContain("\nLast authored note.");
        expect(x.detailHtml).not.toContain("<study note>");
        expect(x.detailHtml).toContain('tabindex="0" role="region"');
    });
});
