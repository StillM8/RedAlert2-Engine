/** Offline binding only. No socket, file execution, live-game action queue or implicit ID matching. */
import type { NativeSetup } from './CnCNetNativeReplay';
import { requireNoDroppedHouseInputs,requireNoSelectionTriggerInputs, isNativeBoundTargetType, type NativeTimeline } from './CnCNetNativeEvents';
import { ActionType } from '@/game/action/ActionType';
import { OrderType } from '@/game/order/OrderType';
import { DataStream } from '@/data/DataStream';

export interface TargetBindings {
    format: 'ra2-native-targets-1';
    package: string;
    map: string;
    seed: number;
    houses: { stock: number; engine: number }[];
    objects: { stock: number; engine: number; simpleDeployer?: true }[];
}
export interface BoundTargetOrder {
    capturedFrame: number;
    scheduledFrame: number;
    nativeHouse: number;
    nativeObject: number;
    enginePlayer: number;
    engineObject: number;
    kind: 'repair' | 'sell' | 'deploy';
}
export interface TargetPlan {
    orders: BoundTargetOrder[];
    otherEvents: number;
}
function unique(
    rows: unknown,
    limit: number,
    lo: number,
    hi: number,
    engineLo: number,
    engineHi: number,
    label: string,
) {
    if (!Array.isArray(rows) || rows.length > limit) throw new Error('Invalid ' + label + ' bindings.');
    const byNative = new Map<number, number>(),
        engineIds = new Set<number>();
    for (const row of rows) {
        if (
            !row ||
            !Number.isInteger(row.stock) ||
            row.stock < lo ||
            row.stock > hi ||
            !Number.isInteger(row.engine) ||
            row.engine < engineLo ||
            row.engine > engineHi ||
            byNative.has(row.stock) ||
            engineIds.has(row.engine)
        )
            throw new Error('Invalid or duplicate ' + label + ' binding.');
        byNative.set(row.stock, row.engine);
        engineIds.add(row.engine);
    }
    return byNative;
}
/** The caller must independently identify both houses and objects for this one match. */
export function bindNativeTargets(
    setup: NativeSetup,
    timeline: NativeTimeline,
    b: TargetBindings,
): TargetPlan {
    if (!setup.closedCleanly || !timeline.clean) throw new Error('Use a cleanly finished local recording.');
    requireNoDroppedHouseInputs(timeline);
    requireNoSelectionTriggerInputs(timeline);
    if (
        b?.format !== 'ra2-native-targets-1' ||
        !(typeof b.package === 'string' && b.package && b.package === setup.packageLabel) ||
        !(typeof b.map === 'string' && b.map && b.map === setup.mapLabel) ||
        !Number.isInteger(b.seed) ||
        b.seed !== setup.seed
    )
        throw new Error('Binding package, map or seed does not match the recording.');
    const houses = unique(b.houses, 32, 0, 31, 0, 31, 'house'),
        objects = unique(b.objects, 4096, 1, 0x7fffffff, 1, 0xffffffff, 'object');
    const simpleDeployers = new Set(b.objects.filter((row) => row.simpleDeployer === true).map((row) => row.engine));
    const expected = timeline.histogram
        .filter((e) => isNativeBoundTargetType(e.type))
        .reduce((n, e) => n + e.count, 0);
    const targeted = timeline.preview.filter((o) => isNativeBoundTargetType(o.type));
    if (expected !== targeted.length)
        throw new Error('Incomplete target order list; use a shorter recording (maximum 1024).');
    const orders = targeted.map((o) => {
        if (o.action.kind !== 'target' || o.action.target.rtti !== 52)
            throw new Error(
                'Unsupported native target kind at frame ' +
                    o.capture +
                    '; only generic object handles (RTTI 52) are supported.',
            );
        const slot = houses.get(o.house),
            id = objects.get(o.action.target.id);
        if (slot === undefined || id === undefined)
            throw new Error('Missing explicit house or object binding at frame ' + o.capture + '.');
        if (o.type === 9 && !simpleDeployers.has(id))
            throw new Error('Deploy requires an independently identified simple-deployer at frame ' + o.capture + '.');
        return {
            capturedFrame: o.capture,
            scheduledFrame: o.execute,
            nativeHouse: o.house,
            nativeObject: o.action.target.id,
            enginePlayer: slot,
            engineObject: id,
            kind: (o.type === 21 ? 'repair' : o.type === 22 ? 'sell' : 'deploy') as BoundTargetOrder['kind'],
        };
    });
    return { orders, otherEvents: timeline.events - orders.length };
}
/** Serialize with the same DataStream that the project engine-action factories consume. Does not process anything. */
export function encodeBoundTarget(o: BoundTargetOrder) {
    if (o.kind === 'deploy') throw new Error('A deploy projection requires the select/deploy action pair.');
    const data = new DataStream(4);
    data.dynamicSize = false;
    data.writeUint32(o.engineObject);
    return {
        type: o.kind === 'repair' ? ActionType.ToggleRepair : ActionType.SellObject,
        player: o.enginePlayer,
        bytes: data.toUint8Array(),
    };
}

/** Native DEPLOY carries one explicit object, not the game's current selection.
 * Return a scoped singleton selection followed by DeploySelected. The caller must
 * rehearse only against an independently identified simple-deployer and its owner
 * in an isolated offline order context. Do not use these bytes as a live action
 * tape, and do not infer native execution timing from the captured frame. */
export function encodeBoundTargetActions(o: BoundTargetOrder) {
    if (o.kind !== 'deploy') return [encodeBoundTarget(o)];
    const select = new DataStream(4);
    select.dynamicSize = false;
    select.writeUint32(o.engineObject);
    return [
        { type: ActionType.SelectUnits, player: o.enginePlayer, bytes: select.toUint8Array() },
        { type: ActionType.OrderUnits, player: o.enginePlayer, bytes: Uint8Array.of(OrderType.DeploySelected, 0) },
    ];
}
