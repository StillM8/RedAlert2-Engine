import { IniFile } from "@/data/IniFile";
import { CombatantSidebarModel } from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { Replay } from "@/network/gamestate/Replay";
import { startBranchingCampaign } from "./BranchingCampaign";

export const tabSpecialNames = ["North", "East", "South", "West"] as const;
export function superWeaponTabBattle(tags: readonly (string | undefined)[] = ["0","1","2","3"], stock = false, resume?: Replay, hideWest = false) {
    const provider = (s1: string, s2: string) =>
        `Strength=1000\nArmor=steel\nOwner=Indigo,Ochre\nCost=200\nPower=100\nSuperWeapon=${s1}\nSuperWeapon2=${s2}`;
    const definitions = tabSpecialNames.map((name, i) => `[${name}]
Type=IronCurtain
Action=IronCurtain
SidebarImage=${name}Icon
DisableableFromShell=no
IsPowered=no
RechargeTime=0.1
SW.AITargeting=NoTarget
SW.FireIntoShroud=yes
SW.RequiresHouse=all
SW.RequiresTarget=all
SW.InitialReady=${i === 3 ? "no" : "yes"}
${i === 3 && hideWest ? "SW.AutoFire=yes\nSW.ShowCameo=no" : ""}
CameoPriority=${i === 2 ? "-5" : "4"}
${tags[i] === undefined ? "" : "tAbInDeX=" + tags[i]}`).join("\n");
    const rulesOverlay = new IniFile(`[General]
BuildSpeed=1
RefundPercent=50%
[BuildingTypes]
1=HUBA
2=HUBB
[HUBA]
${provider("North","East")}
Factory=InfantryType
[HUBB]
${provider("South","West")}
[MECHANIC]
TechLevel=1
Cost=500
CameoPriority=0
[SuperWeaponTypes]
${tabSpecialNames.map((name,i) => i + "=" + name).join("\n")}
${definitions}`);
    const b = startBranchingCampaign(resume, undefined, 1, source => source
        .replace("Credits=10", "Credits=2000\nTechLevel=10")
        .replace("[Structures]", "[Structures]\n1=Lead,HUBA,256,17,18,0,None,0,0,1,Guard,0,0,0,0,0\n2=Lead,HUBB,256,20,18,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[Tags]", "[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]", "[Triggers]\nPROD=Lead,<none>,Enable production,0,1,1,1,0")
        .replace("[Events]", "[Events]\nPROD=1,8,0,0")
        .replace("[Actions]", "[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0"),
        { edition:stock ? "none" : "0.4.0.2", rulesOverlay, artOverlay:new IniFile("[HUBA]\nFoundation=1x1\n[HUBB]\nFoundation=1x1") });
    const model = new CombatantSidebarModel(b.local, b.game);
    const rebuild = () => model.updateAvailableObjects(b.game.art);
    const specialNames = () => model.tabs.map(tab => tab.items.filter(i => i.target.type === SidebarItemTargetType.Special).map(i => i.target.rules.name).sort());
    return { ...b, model, rebuild, specialNames };
}
