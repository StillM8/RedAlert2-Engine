import {test,expect} from "bun:test";
import {PointerType} from "@/engine/type/PointerType";
import {TerrainType} from "@/engine/type/TerrainType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {LandType} from "@/game/type/LandType";
import {OrderType} from "@/game/order/OrderType";
import {ActionType} from "@/game/action/ActionType";
import {runEmptyWaterTargeting as run,type WaterTargetKind} from "../helpers/NpatchEmptyWaterTargeting";

type Result=ReturnType<typeof run>;
const checkActual=(r:Result)=>{
    const water=r.kind.includes("water")||r.kind==="occupied-cell";
    expect(r.actorMode).toBe(r.navalMode);
    expect([r.actorZone,r.shipZone,r.landZone]).toEqual([ZoneType.Ground,ZoneType.Water,ZoneType.Ground]);
    expect(r.actualCell.terrain).toBe(water?TerrainType.Water:TerrainType.Clear);
    expect(r.actualCell.landType).toBe(water?LandType.Water:LandType.Clear);
    expect(r.actualCell.shrouded).toBe(false);
    expect(r.actualCell.occupants).toEqual(r.kind==="occupied-cell"?[r.ids.ship]:r.ids.target?[r.ids.target]:[]);
    expect(r.selected).toEqual([r.ids.actor]);
    expect(r.before.actorHp).toBe(300);expect(r.after.actorHp).toBe(300);
    expect(r.before.shipHp).toBe(500);expect(r.before.landHp).toBe(500);
    expect(r.hashes.length).toBe(65);
};
const checkWire=(r:Result,kind:OrderType)=>{
    expect(r.wire.map(a=>a.type)).toEqual([ActionType.SelectUnits,ActionType.OrderUnits]);
    expect(r.wire[1].bytes[0]).toBe(kind);
    expect(r.queued.map(a=>a.type)).toEqual([ActionType.SelectUnits,ActionType.OrderUnits]);
    expect(r.recorded.length).toBe(1);
    expect(r.recorded[0].print).toBe(r.wire[1].print);
    expect(r.recorded[0].print.startsWith(OrderType[kind]+" order ")).toBe(true);
};

for(const stock of [false,true]){
    for(const kind of ["empty-water","water-unit","water-unit-force","occupied-cell"] as const){
        test(`B72 mode6 genuine ${kind}, stock=${stock}, attack refused with ordinary move fallback`,()=>{
            const raw=run(stock,6,kind,"wire"),move=run(stock,6,kind,"move-wire");
            const ui=kind==="occupied-cell"?undefined:run(stock,6,kind,"ui");
            for(const r of [raw,move,...(ui?[ui]:[])]){
                checkActual(r);expect(r.attackAdmitted).toBe(false);expect(r.shots).toEqual([]);
                expect(r.tasks.some(t=>t.includes("AttackTask"))).toBe(false);
                expect(r.tasks.some(t=>t.includes("MoveTask"))).toBe(true);
                expect([r.after.shipHp,r.after.landHp]).toEqual([500,500]);
            }
            checkWire(raw,raw.orderType);checkWire(move,OrderType.Move);
            expect(raw.hashes).toEqual(move.hashes);
            if(ui){
                expect(ui.pointer).toBe(PointerType.Move);
                expect(ui.emitted).toEqual([{type:OrderType.Move,at:ui.actualCell.at,targetId:ui.ids.target,terminal:false}]);
                expect(ui.recorded.length).toBe(1);expect(ui.recorded[0].print).toBe(move.recorded[0].print);
                expect(ui.hashes).toEqual(move.hashes);
            }
            if(kind==="empty-water"){
                const idle=run(stock,6,kind,"idle");checkActual(idle);
                expect(idle.recorded).toEqual([]);expect(idle.shots).toEqual([]);
                expect(idle.after.actorAt).toEqual(idle.before.actorAt);expect(raw.after.actorAt).not.toEqual(raw.before.actorAt);
                expect(raw.hashes).not.toEqual(idle.hashes);
            }
        },30000);
    }
    const controls:[5|6,WaterTargetKind][]=[[6,"land-unit"],[6,"empty-land"],[5,"empty-water"],[5,"water-unit"],[5,"water-unit-force"],[5,"occupied-cell"]];
    for(const [mode,kind] of controls){
        test(`B72 allowed control mode${mode} ${kind}, stock=${stock}`,()=>{
            const wire=run(stock,mode,kind,"wire"),ui=kind==="occupied-cell"?undefined:run(stock,mode,kind,"ui");
            for(const r of [wire,...(ui?[ui]:[])]){
                checkActual(r);expect(r.attackAdmitted).toBe(true);expect(r.tasks.some(t=>t.includes("AttackTask"))).toBe(true);
                expect(r.shots).toEqual([{tick:mode===5?46:42,weapon:"GAMEPROBE",targetId:r.ids.target,at:r.actualCell.at}]);
                expect(r.after.shipHp).toBe(r.ids.target===r.ids.ship?490:500);
                expect(r.after.landHp).toBe(r.ids.target===r.ids.land?490:500);
            }
            checkWire(wire,wire.orderType);
            if(ui){
                expect(ui.pointer).toBe(PointerType.AttackRange);
                expect(ui.emitted).toEqual([{type:ui.orderType,at:ui.actualCell.at,targetId:ui.ids.target,terminal:!ui.ids.target}]);
                expect(ui.recorded.length).toBe(1);expect(ui.recorded[0].print).toBe(wire.recorded[0].print);
                expect(ui.hashes).toEqual(wire.hashes);
            }
        },30000);
    }
}
