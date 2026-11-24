import { TechTypeExistsCondition } from "@/game/trigger/condition/TechTypeExistsCondition";

/** Ares event 86: no more than the requested count exist across all houses. */
export class TechnoTypeDoesNotExistMoreThanCondition extends TechTypeExistsCondition {
    check(context: any): boolean {
        return this.count(context) <= this.minimum;
    }
}
