import { IniFile } from "@/data/IniFile";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";

export const dual = (reverse = false, bypass = "", inherit = false) => new IniFile(`[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
Armor=light
InheritArmorFromTechno=${inherit ? "yes" : "no"}
[DEPOT]
ShieldType=Barrier
Armor=steel
[VAN]
Primary=${reverse ? "HullShot" : "ShieldShot"}
Secondary=${reverse ? "ShieldShot" : "HullShot"}
[ShieldShot]
Damage=30
ROF=15
Range=8
Speed=100
Projectile=TestInstant
Warhead=ShieldOnly
[HullShot]
Damage=11
ROF=15
Range=8
Speed=100
Projectile=TestInstant
Warhead=HullOnly
[ShieldOnly]
Verses=0%,0%,0%,100%,0%,0%,0%,0%,0%,0%,0%
[HullOnly]
Verses=0%,0%,0%,0%,0%,0%,0%,100%,0%,0%,0%
${bypass}`);

export function healing(initial:number,penetrates=false,extra=""){
    return startOpenTransportScenario("default",new IniFile(`[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
InitialStrength=${initial}
Armor=light
[RIDER]
ShieldType=Barrier
Armor=steel
[OwnShot]
Damage=-40
ROF=18
[DAMAGE]
Verses=100%,100%,100%,50%,100%,100%,100%,100%,100%,100%,100%
Shield.Penetrate=${penetrates?"yes":"no"}
${extra}`));
}
export function actor(g:ReturnType<typeof healing>,name:string){
    return g.game.world.getAllObjects().find((o:any)=>o.name===name)!;
}
