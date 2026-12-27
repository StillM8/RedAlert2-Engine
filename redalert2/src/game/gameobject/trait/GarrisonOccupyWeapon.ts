import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";

/** Canonical first-armed-occupant source, shared by runtime selection and
 * the settled ordinary-garrison checkpoint preflight. */
export function selectGarrisonOccupyWeapon(occupants:readonly {
    id:number;
    rules:{occupyWeapon?:string;eliteOccupyWeapon?:string};
    veteranLevel:VeteranLevel;
}[]):{id:number;name:string}|undefined{
    const source=occupants.find(unit=>unit.rules.occupyWeapon);
    if(!source)return undefined;
    return {id:source.id,name:(source.veteranLevel===VeteranLevel.Elite&&source.rules.eliteOccupyWeapon)||source.rules.occupyWeapon!};
}

/** Only the ordinary dynamically armed urban host, not a static/special,
 * power-bonus, death or other weapon-bearing building. */
export function isOrdinaryGarrisonWeaponHost(host:any):boolean{
    const r=host?.rules;
    return !!(host?.isBuilding?.()&&host.garrisonTrait&&r&&!r.occupantsPowerBonus&&
        !r.primary&&!r.secondary&&!r.elitePrimary&&!r.eliteSecondary&&!r.weaponCount&&!r.deathWeapon&&
        !r.explodes&&!host.explodes&&!host.crashableTrait&&!host.overpoweredTrait);
}
