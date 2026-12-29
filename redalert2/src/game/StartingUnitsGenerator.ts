import { ObjectType } from '@/engine/type/ObjectType';
interface Unit {
    name: string;
    cost: number;
    isAvailableTo: (owner: any) => boolean;
    hasOwner: (owner: any) => boolean;
}
interface GeneratedUnit {
    name: string;
    type: ObjectType;
    count: number;
}
export class StartingUnitsGenerator {
    static generate(multiplier: number, preferredUnits: string[], availableUnits: Unit[], owner: any,
        options?: { roster?: Unit[]; averageCost?: number }): GeneratedUnit[] {
        const average = options?.averageCost ?? (availableUnits.length
            ? Math.round(availableUnits.reduce((sum, unit) => sum + unit.cost, 0) / availableUnits.length) : 0);
        const totalCost = average * multiplier;
        if (!Number.isFinite(totalCost) || totalCost <= 0) return [];
        const generatedUnits: GeneratedUnit[] = [];
        let remainingCost = totalCost;
        // An explicit Ares roster replaces the ordinary owner/technology pool.
        const filteredUnits = (options?.roster ?? availableUnits.filter(unit => unit.isAvailableTo(owner) && unit.hasOwner(owner)))
            .filter(unit => Number.isFinite(unit.cost) && unit.cost > 0);
        const preferredUnitList = filteredUnits.filter(unit => preferredUnits.includes(unit.name));
        const vehiclesOnly = preferredUnitList.length === filteredUnits.length;
        for (const unit of preferredUnitList) {
            if (remainingCost <= 0)
                break;
            const costPerUnit = (vehiclesOnly ? 1 : 2 / 3) / preferredUnitList.length;
            const unitCount = Math.ceil((costPerUnit * totalCost) / unit.cost);
            remainingCost -= unitCount * unit.cost;
            generatedUnits.push({
                name: unit.name,
                type: ObjectType.Vehicle,
                count: unitCount
            });
        }
        const remainingUnits = filteredUnits.filter(unit => !preferredUnitList.includes(unit));
        const costPerRemainingUnit = remainingCost / remainingUnits.length;
        for (const unit of remainingUnits) {
            if (remainingCost <= 0)
                break;
            const unitCount = Math.ceil(costPerRemainingUnit / unit.cost);
            remainingCost -= unitCount * unit.cost;
            generatedUnits.push({
                name: unit.name,
                type: ObjectType.Infantry,
                count: unitCount
            });
        }
        return generatedUnits;
    }
}
