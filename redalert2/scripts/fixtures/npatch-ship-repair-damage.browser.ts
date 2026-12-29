import "@/setupThreeGlobal";
import {shipRepairDamageBattle} from "@/test/helpers/NpatchShipRepairDamage";
import {shipRepairDamageCases} from "@/test/helpers/NpatchShipRepairDamageCases";
(window as any).runShipRepairDamage=()=>Object.fromEntries(shipRepairDamageCases.map(c=>[c.name,
    {actual:shipRepairDamageBattle(c),repeat:shipRepairDamageBattle(c)}]));
