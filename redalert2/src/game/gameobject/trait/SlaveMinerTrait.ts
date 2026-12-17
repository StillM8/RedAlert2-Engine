import { fnv32aStrings } from "@/util/math";
import { NotifyBuildStatus } from './interface/NotifyBuildStatus';
import { NotifyDestroy } from './interface/NotifyDestroy';
import { NotifyOwnerChange } from './interface/NotifyOwnerChange';
import { NotifyUnspawn } from './interface/NotifyUnspawn';
import { Building, BuildStatus } from '@/game/gameobject/Building';
import { ObjectType } from '@/engine/type/ObjectType';
import { RadialBackFirstTileFinder } from '@/game/map/tileFinder/RadialBackFirstTileFinder';

/**
 * Yuri's slave miner (Enslaves=SLAV): the building acts as a refinery (flags
 * derived in TechnoRules) and this trait manages its slave workforce —
 * spawned when the miner finishes, transferred with the miner on capture,
 * and freed to the attacker when the miner dies (retail behavior: killing a
 * slave miner liberates the surviving slaves to the liberator). On undeploy
 * the workforce is orphaned in place and re-adopted by the next miner that
 * deploys, so slaves survive a move without ever duplicating.
 */
export class SlaveMinerTrait {
    private slaves = new Set<any>();

    [NotifyBuildStatus.onStatusChange](oldStatus: BuildStatus, building: Building, context: any): void {
        if (building.buildStatus !== BuildStatus.Ready ||
            oldStatus !== BuildStatus.BuildUp ||
            (building.owner as any).isNeutral) {
            return;
        }
        const rules: any = building.rules;
        if (!context.rules.hasObject(rules.enslaves, ObjectType.Infantry)) {
            console.warn(`Slave type "${rules.enslaves}" is not an infantry type.`);
            return;
        }
        const slaveRules = context.rules.getObject(rules.enslaves, ObjectType.Infantry);
        // A redeployed miner first re-adopts its old workforce: slaves
        // orphaned by an undeploy keep working for the next miner instead of
        // being dismissed.
        const orphans = context.getWorld().getAllObjects().filter((obj: any) => obj.isInfantry?.() &&
            obj.rules.slaved &&
            obj.owner === building.owner &&
            !obj.isDestroyed &&
            (!obj.slaveOwnerMiner || obj.slaveOwnerMiner.isDestroyed || !obj.slaveOwnerMiner.isSpawned));
        for (const orphan of orphans.slice(0, rules.slavesNumber)) {
            orphan.slaveOwnerMiner = building;
            this.slaves.add(orphan);
        }
        for (let i = this.slaves.size; i < rules.slavesNumber; i++) {
            const slave = context.createUnitForPlayer(slaveRules, building.owner);
            let fallbackTile: any;
            const spawnTile = new RadialBackFirstTileFinder(context.map.tiles, context.map.mapBounds, building.tile, building.getFoundation(), 1, 2, (tile: any) => {
                const isValidTile = context.map.terrain.getPassableSpeed(tile, slave.rules.speedType, true, false) > 0 &&
                    Math.abs(tile.z - building.tile.z) < 2 &&
                    !context.map.terrain.findObstacles({ tile, onBridge: undefined }, slave).length;
                if (!fallbackTile && isValidTile) {
                    fallbackTile = tile;
                }
                return isValidTile;
            }).getNextTile() ?? fallbackTile;
            if (!spawnTile) {
                building.owner.removeOwnedObject(slave);
                slave.dispose();
                console.warn(`[SlaveMinerTrait] no spawn tile for slave ${i + 1}/${rules.slavesNumber} of "${building.name}"#${building.id}`);
                continue;
            }
            context.spawnObject(slave, spawnTile);
            slave.slaveOwnerMiner = building;
            this.slaves.add(slave);
        }
    }

    [NotifyOwnerChange.onChange](building: any, oldOwner: any, world: any): void {
        // Captured miner: the workforce follows the new owner.
        for (const slave of this.aliveSlaves()) {
            if (slave.owner === oldOwner) {
                world.changeObjectOwner(slave, building.owner);
            }
        }
    }

    [NotifyDestroy.onDestroy](building: any, world: any, attacker: any): void {
        const liberator = attacker?.player ?? attacker?.obj?.owner ?? attacker?.owner;
        for (const slave of this.aliveSlaves()) {
            if (slave.owner === building.owner &&
                liberator &&
                liberator !== building.owner &&
                !liberator.defeated &&
                (liberator.isCombatant?.() ?? true)) {
                world.changeObjectOwner(slave, liberator);
            }
        }
        this.slaves.clear();
    }

    [NotifyUnspawn.onUnspawn](building: any, world: any): void {
        // Undeploy back into the mobile miner: the workforce is orphaned in
        // place and re-adopted by the next miner that deploys (no duplicates:
        // spawn tops up only past the adopted count).
        for (const slave of this.aliveSlaves()) {
            if (slave.slaveOwnerMiner === building) {
                slave.slaveOwnerMiner = undefined;
            }
        }
        this.slaves.clear();
    }

    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * the slaves the miner owns decide what it sends where, so two clients that disagree about them mine differently.
     */
    getHash(): number {
        return fnv32aStrings([
            "SlaveMinerTrait",
            ...[...this.slaves].map((slave: any) => slave?.id ?? -1).sort((a: number, b: number) => a - b),
        ]);
    }
    private aliveSlaves(): any[] {
        return [...this.slaves].filter(slave => slave.isSpawned && !slave.isDestroyed && !slave.isDisposed);
    }
}
