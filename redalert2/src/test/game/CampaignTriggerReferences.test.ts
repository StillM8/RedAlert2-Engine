import { expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { TagsReader } from "@/data/map/tag/TagsReader";
import { TriggerReader } from "@/data/map/trigger/TriggerReader";
import { ObjectType } from "@/engine/type/ObjectType";
import { ObjectSelectedEvent } from "@/game/event/ObjectSelectedEvent";
import { GameEventBus } from "@/game/GameEventBus";
import { UnitSelection } from "@/game/gameobject/selection/UnitSelection";
import { TriggerManager } from "@/game/trigger/TriggerManager";

function section(name: string, records: Record<string, string>): IniSection {
    const result = new IniSection(name);
    for (const [key, value] of Object.entries(records)) result.set(key, value);
    return result;
}

function actions(...rows: [number, string | number][]): string {
    return [rows.length, ...rows.map(([type, p2]) => `${type},0,${p2},0,0,0,0,0`)].join(",");
}

test("selecting the tagged scout dispatches mixed-case campaign trigger operands", () => {
    const helpers = ["ObjEnable", "ObjForce", "ObjDisable", "ObjDestroy", "ObjNamed"];
    const ids = ["Briefing", ...helpers];
    const tags = new TagsReader().read(section("Tags", Object.fromEntries(
        ids.map(id => [id + "Tag", `0,${id} tag,${id}`]),
    )));
    const parsed = new TriggerReader().read(
        section("Triggers", Object.fromEntries(ids.map(id => [id,
            `<none>,<none>,${id === "ObjNamed" ? "Second objective" : "Step " + id},${Number(id === "ObjEnable")},1,1,1,0`,
        ]))),
        section("Events", Object.fromEntries(ids.map(id => [id, id === "Briefing" ? "1,33,0,0" : "1,0,0,0"]))),
        section("Actions", {
            Briefing: actions(
                [53, "objENABLE"], [22, "ObjEnable"], // enable, then force via canonical ID
                [22, "objFORCE"],
                [54, "objDISABLE"], [22, "ObjDisable"], // disabled objective must not run
                [12, "objDESTROY"], [22, "ObjDestroy"], // destroyed objective must not run
                [22, "SECOND objective"], // keep authored display-name lookup
            ),
            ...Object.fromEntries(helpers.map((id, i) => [id, actions([56, i + 1])])),
        }), tags,
    );
    const bus = new GameEventBus();
    const manager = new TriggerManager();
    const player = { name: "Commander" };
    const scout: any = {
        id: 1, name: "Scout", type: ObjectType.Infantry, rx: 0, ry: 0, owner: player,
        isBuilding: () => false, isTechno: () => true, rules: { selectable: true }, isSpawned: true,
    };
    const game: any = {
        difficulty: "normal", campaignMode: true, localPlayer: player, events: bus, triggers: manager,
        map: {
            getInitialMapObjects: () => ({ technos: [{ ...scout, tag: "BriefingTag" }] }),
            tiles: { getByMapCoords: () => ({ rx: 0, ry: 0 }) }, getObjectsOnTile: () => [scout],
            getTags: () => tags, getTriggers: () => parsed.triggers,
        },
    };
    manager.init(game);
    const selection = new UnitSelection();
    selection.setEventSink(unit => bus.dispatch(new ObjectSelectedEvent(unit, player)));
    const flags = () => helpers.map((_, i) => manager.getLocalVariable(i + 1));
    selection.addToSelection({ ...scout, id: 2, name: "Untagged scout" });
    manager.update(game);
    expect(flags()).toEqual([false, false, false, false, false]);
    selection.addToSelection(scout);
    manager.update(game);
    expect(flags()).toEqual([true, true, false, false, true]);
    manager.dispose();
});
