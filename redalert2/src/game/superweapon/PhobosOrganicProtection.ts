import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {Warhead} from "@/game/Warhead";
import type {Game} from "@/game/Game";
import type {OrganicProtectionEffect} from "@/extensions/phobos/OrganicProtectionRules";

type Kind="iron-curtain"|"force-shield";

/**
 * Phobos v0.4.0.2 FootClass_IronCurtain_Organics.
 * Only the ordinary ground infantry/organic-vehicle activation seam is
 * modeled here; return undefined for existing stock/nonorganic/other paths.
 */
export function resolvePhobosOrganicProtection(game:Game,object:any,kind:Kind):OrganicProtectionEffect|undefined {
    if(game.rules?.phobosEdition!=="0.4.0.2" || object.zone!==ZoneType.Ground ||
        !(object.isInfantry?.() || (object.isVehicle?.() && object.rules.organic))) return undefined;
    const global=game.rules.combatDamage;
    return kind==="iron-curtain"
        ? object.rules.phobosIronCurtainEffect??global.phobosIronCurtainEffectOnOrganics??"kill"
        : object.rules.phobosForceShieldEffect??global.phobosForceShieldEffectOnOrganics??"kill";
}

/** Native kill branch uses current body HP directly, with the source house. */
export function killPhobosOrganicProtection(game:Game,object:any,owner:any,kind:Kind):void {
    if(object.isDestroyed||object.isDisposed||!object.healthTrait)return;
    const global=game.rules.combatDamage,source={player:owner};
    const names=kind==="iron-curtain"
        ? [object.rules.phobosIronCurtainKillWarhead,global.phobosIronCurtainKillOrganicsWarhead,global.c4Warhead]
        : [object.rules.phobosForceShieldKillWarhead,global.phobosForceShieldKillOrganicsWarhead,global.c4Warhead];
    const ini=game.rules.getIni();
    const valid=names.find(name=>typeof name==="string"&&name.length&&ini.getSection(name));
    if(!valid) {
        // A missing C4 fallback in incomplete authored content must not
        // prevent the existing kill disposition or fabricate a warhead.
        game.destroyObject(object,source);
        return;
    }
    const warhead=new Warhead(game.rules.getWarhead(valid));
    // ReceiveDamage(..., IgnoreDefenses=true) is not an area detonation.
    // Direct source-house-only damage deliberately has no fabricated
    // weapon; the existing Warhead attribution interface overtypes this
    // same runtime shape in other direct-damage callers.
    warhead.inflictDamage(object.healthTrait.getHitPoints(),object,source as any,game as any,false,{fixedAmount:true});
}
