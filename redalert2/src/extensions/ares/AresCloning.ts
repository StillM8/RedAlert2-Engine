import { ObjectType } from "@/engine/type/ObjectType";
import { FactoryType } from "@/game/rules/TechnoRules";
import { BuildStatus } from "@/game/gameobject/Building";
import { getFoundationCells } from "@/game/art/Foundation";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { Infantry } from "@/game/gameobject/Infantry";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { NotifyProduceUnit } from "@/game/trait/interface/NotifyProduceUnit";
import { FactoryProduceUnitEvent } from "@/game/event/FactoryProduceUnitEvent";

const normalized = (name:string) => name.trim().toLowerCase();
function explicitCloneSources(produced:any):Set<string>{
    return new Set<string>((produced.clonedAt ?? []).map(normalized)
        .filter(name=>name && name!=="none" && name!=="<none>"));
}

/** Ares 3.0 and Antares KickOutClones: explicit sources replace both
 * defaults; infantry otherwise uses vats, vehicles use same-naval facilities.
 * A real Factory= building is never a clone source. */
export function getAresCloneSources(factory: any, produced: any): any[] {
    const owner=factory.owner;
    if (!owner || factory.rules?.cloning || produced.cloneable === false ||
        ![ObjectType.Infantry,ObjectType.Vehicle].includes(produced.type)) return [];
    const category=factory.rules?.factory;
    if (![FactoryType.InfantryType,FactoryType.UnitType,FactoryType.NavalUnitType].includes(category)) return [];
    const explicit=explicitCloneSources(produced);
    return [...owner.buildings].filter((candidate:any)=>{
        if (candidate===factory || candidate.owner!==owner || candidate.rules?.factory ||
            !candidate.isSpawned || candidate.isDestroyed || candidate.isDisposed || candidate.limboData ||
            candidate.buildStatus!==BuildStatus.Ready || candidate.warpedOutTrait?.isActive?.()) return false;
        if(explicit.size) return explicit.has(normalized(candidate.name));
        if(produced.type===ObjectType.Infantry) return candidate.rules.cloning===true;
        return candidate.rules.aresBuilding?.cloningFacility===true &&
            !!candidate.rules.naval===!!factory.rules.naval;
    });
}

/** Failed substitutions never abort or refund the completed paid original. */
function getCloneRules(produced:any, world:any):any|undefined {
    if(!produced.clonedAs) return produced;
    const registered=produced.type===ObjectType.Infantry ? world.rules.infantryRules : world.rules.vehicleRules;
    const name=world.rules.hasObject(produced.clonedAs,produced.type) ? produced.clonedAs :
        [...registered.keys()].find((key:string)=>normalized(key)===normalized(produced.clonedAs));
    if(!name)return undefined;
    const clone=world.rules.getObject(name,produced.type);
    return clone?.type===produced.type ? clone : undefined;
}

/** An actual exit must be a legal free cell adjacent to the source's
 * footprint. Do not create a second queue, teleport to a distant cell or
 * place a unit inside an occupied building. Infantry may share a legal
 * cell only if its individual subcell is available. */
function findCloneExit(facility:any, clone:any, world:any):any|undefined {
    const {map}=world;
    const infantry=clone.isInfantry();
    const legal=(tile:any)=>{
        if(!map.terrain.getPassableSpeed(tile,clone.rules.speedType,infantry,false))return false;
        const slots=infantry?Infantry.SUB_CELLS:[0];
        for(const slot of slots){
            if(infantry) {
                clone.position.subCell=slot;
                if(map.getGroundObjectsOnTile(tile).some((other:any)=>other.isInfantry?.() &&
                    (other.position.subCell===slot || other.position.desiredSubCell===slot))) continue;
            }
            if(!map.terrain.findObstacles({tile,onBridge:false},clone).length)return true;
        }
        return false;
    };
    const foundation=facility.getFoundation();
    if(!foundation.custom){
        // Retain the established rectangular exit preference exactly.
        return new RadialTileFinder(map.tiles,map.mapBounds,facility.tile,foundation,1,1,legal).getNextTile();
    }
    // An Ares custom outline and bounding rectangle can include unoccupied
    // space. Walking their oversized outer ring allowed a clone to teleport
    // across an actual blockade. Enumerate only the eight-neighbor boundary
    // of the declared occupied cells, checking each distinct tile once.
    const occupied=getFoundationCells(foundation);
    const seen=new Set(occupied.map(({x,y})=>x+","+y));
    const offsets=[[1,1],[0,1],[-1,1],[1,0],[1,-1],[-1,-1],[0,-1],[-1,0]];
    for(const cell of occupied){
        for(const [dx,dy] of offsets){
            const x=cell.x+dx,y=cell.y+dy,key=x+","+y;
            if(seen.has(key))continue;
            seen.add(key);
            const tile=map.tiles.getByMapCoords(facility.tile.rx+x,facility.tile.ry+y);
            if(tile && map.mapBounds.isWithinBounds(tile) && legal(tile))return tile;
        }
    }
    return undefined;
}

export function produceAresClones(factory:any,produced:any,world:any):void {
    const sources=getAresCloneSources(factory,produced);
    if(!sources.length)return;
    const rules=getCloneRules(produced,world);
    if(!rules)return;
    const legacySameType=rules===produced && produced.type===ObjectType.Infantry && !explicitCloneSources(produced).size;
    for(const facility of sources){
        const clone=world.createUnitForPlayer(rules,factory.owner);
        const tile=findCloneExit(facility,clone,world);
        if(!tile){
            // createUnitForPlayer temporarily registers ownership. Undo it
            // without destruction, bounty, unit-lost or another paid ticket.
            factory.owner.removeOwnedObject(clone);
            clone.dispose();
            continue;
        }
        // Prior to the shared clone routine a default vat used the ordinary
        // infantry production rank policy. Do not copy XP or rank from the
        // paid unit, or impose this legacy bonus on a new substitute/source.
        const vat=facility.factoryTrait?.isCloningVats===true;
        if(vat && legacySameType && rules.trainable && clone.veteranTrait &&
            clone.veteranLevel<VeteranLevel.Veteran && factory.owner.canProduceVeteran(rules)){
            clone.veteranTrait.ensureStartingVeterancy(Math.min(VeteranLevel.Veteran, world.rules.general.veteran.getVeteranCap()));
        }
        clone.direction=270;
        world.spawnObject(clone,tile);
        world.traits.filter(NotifyProduceUnit).forEach((trait:any)=>
            trait[NotifyProduceUnit.onProduce](clone,world));
        world.events.dispatch(new FactoryProduceUnitEvent(clone, false, facility));
        // Legal kickout is already complete. A stock vat still accepts a
        // player rally, so send this unit to the vat's own eligible destination
        // without claiming the paid queue or treating a plain clone source
        // as a factory. Preserve a real bridge-layer destination when present.
        const rally=vat ? facility.rallyTrait?.findRallyNodeForUnit(clone,world.map) : undefined;
        if(rally && (rally.tile!==tile || rally.onBridge)){
            clone.unitOrderTrait.addTaskNext(new MoveTask(world,rally.tile,!!rally.onBridge));
        }
    }
}
