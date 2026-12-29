import { test } from "bun:test";
import { runIfvEmpty } from "../helpers/AresIfvEmptyMode";
import { assertIfvEmpty } from "../helpers/AresIfvEmptyAssertions";
for(const kind of ["explicit","legacy","stock"] as const){
    test("Paid authored IFV boards and unloads, restores base "+kind,()=>{
        const r=runIfvEmpty({kind});
        console.log("IFV EMPTY",JSON.stringify({kind,credits:r.booked.credits,defaultMode:r.defaultMode,board:{weapon:r.booked.weapon,turret:r.booked.turret,ui:r.booked.ui},normal:r.normal.after,unloaded:r.unloaded,standardAttack:r.standardAttack}));
        assertIfvEmpty(kind,r);
    },30000);
}
