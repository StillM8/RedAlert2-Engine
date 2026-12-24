import { expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DiploScreen } from "@/gui/screen/game/gameMenu/DiploScreen";

function renderDiplomacy(campaignMode: boolean) {
    // Map-only campaigns have a live campaign Game but no launch-session fields
    // and no registered multiplayer mode zero.
    const queried: string[] = [];
    let html = "";
    const strings = { get: (key: string) => key === "GUI:Campaign" ? "Story mission" : key };
    const menu = new DiploScreen(strings, { render: (view) => {
        html = renderToStaticMarkup(React.createElement(view.props.component, view.props.props));
        return [];
    } }, { onFrame: { subscribe() {}, unsubscribe() {} } }, { getById: (id) => {
        queried.push(id);
        if (id === "0") throw Error("No multiplayer playlist zero");
        return { label: "Skirmish playlist" };
    } }, {}, new Set());
    try {
        menu.onEnter({ game: { campaignMode, gameOpts: { gameMode: campaignMode ? "0" : "2", mapTitle: "Sample" },
            alliances: { filterByPlayer: () => [] }, getNonNeutralPlayers: () => [] }, isSinglePlayer: true } as any);
    } finally { void menu.onLeave(); }
    return { html, queried };
}
test("Diplomacy honors map-derived campaign mode without consulting a multiplayer playlist", () => {
    const { html, queried } = renderDiplomacy(true);
    expect(html).toContain("Story mission");
    expect(queried).toEqual([]);
});
test("single-player skirmish Diplomacy still resolves its selected playlist", () => {
    const { html, queried } = renderDiplomacy(false);
    expect(html).toContain("Skirmish playlist");
    expect(queried).toEqual(["2"]);
});
