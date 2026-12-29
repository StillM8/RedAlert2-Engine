import { ObjectType } from "@/engine/type/ObjectType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";

function literalName(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

/** Initial candidate Type Select scope: the ordinary authored tracked forms
 * already covered by the atomic #169 conversion, not the conversion itself. */
function ordinaryPairForm(rule: any): boolean {
    const ini = rule?.ini;
    const facing = ini?.getNumber("DeployingFacing", -1);
    return rule?.type === ObjectType.Vehicle && rule.selectable === true &&
        ini?.getBool("IsSimpleDeployer", false) === true &&
        ini?.getBool("TrueConversion", false) === true &&
        (facing === -1 || facing === -2) && !literalName(ini?.getString("DeployingAnim")) &&
        rule.locomotor === LocomotorType.Vehicle && rule.movementZone === MovementZone.Normal &&
        rule.speedType === SpeedType.Track && !rule.naval && !rule.consideredAircraft &&
        !rule.balloonHover && !rule.harvester && !rule.enslaves && !rule.slaved &&
        !rule.passengers && !rule.spawns && !rule.isGattling &&
        (rule.ammo === undefined || rule.ammo === -1) && !rule.deploysInto && !rule.deployFire &&
        !rule.aresAntaresType?.convert && !rule.aresAttachEffect && !rule.poweredUnit &&
        !rule.ares?.poweredBy?.providers?.length && !rule.aresUnit?.other?.groupAs;
}

/** The maintainer's #169 section 6 example explicitly links the two forms
 * for T by authoring UndeploysInto in both directions. Require that exact
 * reciprocal, registered pair and its corresponding UnloadingClass links.
 * Do not walk a graph, infer one-way aliases, or call any morph/task code.
 * The returned key is only compared within the separate UI pair-key set. */
export function resolveNpatchTrueConversionSelectionPair(game: any, unit: any): string | undefined {
    const rules = game?.rules, source = unit?.rules;
    if (rules?.npatchEdition !== "extended-169" || rules.phobosEdition !== "none" ||
        unit?.isVehicle?.() !== true || !ordinaryPairForm(source) || source.name !== unit.name ||
        !rules.hasObject(source.name, ObjectType.Vehicle) ||
        rules.getObject(source.name, ObjectType.Vehicle) !== source) return undefined;

    const name = literalName(source.undeploysInto);
    if (!name || name === source.name || literalName(source.unloadingClass) !== name ||
        !rules.hasObject(name, ObjectType.Vehicle)) return undefined;

    const target = rules.getObject(name, ObjectType.Vehicle);
    if (target.name !== name || !ordinaryPairForm(target) ||
        literalName(target.undeploysInto) !== source.name ||
        literalName(target.unloadingClass) !== source.name ||
        rules.general?.baseUnit?.includes(source.name) || rules.general?.baseUnit?.includes(name) ||
        !game.art?.hasObject?.(source.name, ObjectType.Vehicle) ||
        !game.art?.hasObject?.(name, ObjectType.Vehicle)) return undefined;

    return JSON.stringify([source.name, name].sort());
}
