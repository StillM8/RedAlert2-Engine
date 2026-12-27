import { expect, test } from "bun:test";
import { OrderType } from "@/game/order/OrderType";
import { Replay } from "@/network/gamestate/Replay";
import { routes, startBranchingCampaign as start } from "@/test/helpers/BranchingCampaign";

// IDs are opaque. The extra leading zero is significant; display names are
// labels, not object attachment IDs. Definition spelling survives retirement.
const map = (source: string) => source
    .replace("0,PRIMARYTAG,0", "0,00aA9,0")
    .replace("0,ALTTAG,0", "0,West courier,0")
    .replace("PRIMARYTAG=0,West courier,PRIMARY", "00Aa9=2,Old label,PRIMARY\n00AA9=0,West courier,PRIMARY")
    .replace("ALTTAG=0", "000Aa9=0")
    .replace("[Tags]", "[Tags]\nAb00CD=0,Goal cell,ENTER")
    .replace("[Triggers]", "[Triggers]\nENTER=Lead,<none>,Reach tile,0,1,1,1,0")
    .replace("[Events]", "[Events]\nENTER=1,1,0,-1")
    .replace("[Actions]", "[Actions]\nENTER=1,56,0,22,0,0,0,0,0")
    .replace("[VariableNames]", "[VariableNames]\n22=TileReached,0") +
    "\n[CellTags]\n22021=aB00cd\n";

test("mixed-case object tag binds to its authored ID, retires once and preserves the mission win after cold restore", () => {
    const live = start(undefined, undefined, 1, map);
    try {
        const couriers = live.game.world.getAllObjects().filter(o => o.name === "MECHANIC");
        const primary = couriers.find(o => o.tile.ry === 22)!;
        const alternate = couriers.find(o => o.tile.ry === 21)!;
        expect(live.game.map.getTags().filter((t: { id: string }) => t.id.toLowerCase() === "00aa9")).toHaveLength(1);
        expect(primary.tag).toMatchObject({ id: "00Aa9", name: "West courier", lifetime: 0 });
        expect(alternate.tag).toBeUndefined();
        live.select("alternate"); live.step(3);
        expect(live.status().armed).toBe(false);
        live.select("primary"); live.step(20);
        expect(live.status().armed).toBe(true);
        expect(live.game.triggers.captureState().retired?.tags).toEqual(["00Aa9"]);
        const save = new Replay(); save.unserialize(live.checkpoint());
        const restored = start(save, undefined, 1, map);
        try {
            restored.step(save.finishedTick);
            expect(restored.game.triggers.getHash()).toBe(live.game.triggers.getHash());
            live.step(100); restored.step(100);
            expect(restored.status()).toEqual(live.status());
            expect(live.status()).toMatchObject({ victory: true, next: routes.primary });
        } finally { restored.dispose(); }
    } finally { live.dispose(); }
});

test("ordinary ground movement onto the mixed-case cell tag changes the objective only on the authored cell", () => {
    const run = start(undefined, undefined, 1, map);
    try {
        const tagged = run.game.map.tiles.getByMapCoords(21, 22)!;
        expect(tagged.tag?.id).toBe("Ab00CD");
        const unit = run.game.world.getAllObjects().find(o => o.name === "MECHANIC" && o.tile.ry === 22)!;
        run.step(12);
        expect(run.game.triggers.getLocalVariable(22)).toBe(false);
        run.actions.orderUnits([unit.id], OrderType.Move, 21, 22);
        run.step(80);
        expect([unit.tile.rx, unit.tile.ry]).toEqual([21, 22]);
        expect(run.game.triggers.getLocalVariable(22)).toBe(true);
        expect(run.game.triggers.captureState().retired?.tags).toEqual(["Ab00CD"]);
    } finally { run.dispose(); }
});
