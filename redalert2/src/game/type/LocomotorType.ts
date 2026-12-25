import { SpeedType } from './SpeedType';
export enum LocomotorType {
    Statue = 0,
    Aircraft = 1,
    Chrono = 2,
    Hover = 3,
    Infantry = 4,
    Jumpjet = 5,
    Missile = 6,
    Ship = 7,
    Vehicle = 8,
    Tunnel = 9,
    DropPod = 10,
    Mech = 11,
    Levitate = 12,
    /** Parsed explicitly, but intentionally has no runtime movement implementation. */
    Unsupported = -1
}
export const locomotorTypesByClsId = new Map<string, LocomotorType>([
    ['{4A582746-9839-11d1-B709-00A024DDAFD1}', LocomotorType.Aircraft],
    ['{4A582747-9839-11d1-B709-00A024DDAFD1}', LocomotorType.Chrono],
    ['{4A582742-9839-11d1-B709-00A024DDAFD1}', LocomotorType.Hover],
    ['{4A582744-9839-11d1-B709-00A024DDAFD1}', LocomotorType.Infantry],
    ['{92612C46-F71F-11d1-AC9F-006008055BB5}', LocomotorType.Jumpjet],
    ['{B7B49766-E576-11d3-9BD9-00104B972FE8}', LocomotorType.Missile],
    ['{2BEA74E1-7CCA-11d3-BE14-00104B62A16C}', LocomotorType.Ship],
    ['{4A582741-9839-11d1-B709-00A024DDAFD1}', LocomotorType.Vehicle],
    ['{4A582743-9839-11d1-B709-00A024DDAFD1}', LocomotorType.Tunnel],
    ['{4A582745-9839-11d1-B709-00A024DDAFD1}', LocomotorType.DropPod],
    ['{55D141B8-DB94-11d1-AC98-006008055BB5}', LocomotorType.Mech],
    ['{3DC0B295-6546-11D3-80B0-00902792494C}', LocomotorType.Levitate],
]);

// Phobos v0.4.0.2's public rule names. These select the existing locomotors;
// they do not alter speed defaults or fall back to Chrono for unknown names.
const locomotorAliases = new Map<string, LocomotorType>([
    ["DRIVE", LocomotorType.Vehicle], ["JUMPJET", LocomotorType.Jumpjet],
    ["HOVER", LocomotorType.Hover], ["ROCKET", LocomotorType.Missile],
    ["TUNNEL", LocomotorType.Tunnel], ["WALK", LocomotorType.Infantry],
    ["DROPPOD", LocomotorType.DropPod], ["FLY", LocomotorType.Aircraft],
    ["TELEPORT", LocomotorType.Chrono], ["MECH", LocomotorType.Mech],
    ["SHIP", LocomotorType.Ship],
]);

/** Resolve authored CLSIDs and documented aliases, retaining spelling for diagnostics. */
export function resolveLocomotorType(value: string | undefined): LocomotorType | undefined {
    if (!value) return undefined;
    const normalized = value.trim().toLocaleUpperCase('en-US');
    const alias = locomotorAliases.get(normalized);
    if (alias !== undefined) return alias;
    for (const [clsid, type] of locomotorTypesByClsId) {
        if (clsid.toLocaleUpperCase('en-US') === normalized) return type;
    }
    return undefined;
}
export const defaultSpeedsByLocomotor = new Map<LocomotorType, SpeedType>([
    [LocomotorType.Infantry, SpeedType.Foot],
    [LocomotorType.Ship, SpeedType.Float],
    [LocomotorType.Hover, SpeedType.Hover],
    [LocomotorType.Jumpjet, SpeedType.Winged],
    [LocomotorType.Aircraft, SpeedType.Winged],
    [LocomotorType.Missile, SpeedType.Winged]
]);
(LocomotorType as any).locomotorTypesByClsId = locomotorTypesByClsId;
(LocomotorType as any).defaultSpeedsByLocomotor = defaultSpeedsByLocomotor;
