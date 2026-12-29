import { startBranchingCampaign } from "./BranchingCampaign";
import { IniFile } from "@/data/IniFile";
import { resolvePackageProfile, readPackageProfileDeclaration } from "@/content/PackageProfile";
import { resolvePhobosEdition } from "@/extensions/phobos/MissionVariables";
import { resolvePhobosInheritance } from "@/extensions/phobos/IniOptions";
import { OrderType } from "@/game/order/OrderType";

export function inheritanceCombat(extensions:string, ownDamage="") {
    const profile=resolvePackageProfile(readPackageProfileDeclaration(new IniFile("[General]\nBaseProfile=yr\nExtensions="+extensions).getSection("General")));
    const overlay=new IniFile(`[MECHANIC]
Engineer=no
Primary=ParentShot
CanPassiveAquire=no
[ParentShot]
$Inherits=LeftTemplate,RightTemplate
Damage=${ownDamage}
Range=7
ROF=60
Speed=100
Warhead=DAMAGE
Projectile=Quick
[LeftTemplate]
$Inherits=RemoteTemplate
[RightTemplate]
Damage=99
[Quick]
Inviso=yes
AG=yes
`);
    const run=startBranchingCampaign(undefined,undefined,1,s=>s+"\n[RemoteTemplate]\nDamage=17\n",{
        edition:resolvePhobosEdition(profile.extensions),inheritance:resolvePhobosInheritance(profile.extensions),rulesOverlay:overlay});
    const objs=run.game.world.getAllObjects(), target=objs.find(o=>o.name==="DEPOT")!,unit=objs.find(o=>o.name==="MECHANIC")!;
    return {...run, hp:()=>target.healthTrait.getHitPoints(), shoot:()=>run.actions.orderUnits([unit.id],OrderType.Attack,target.id)};
}
