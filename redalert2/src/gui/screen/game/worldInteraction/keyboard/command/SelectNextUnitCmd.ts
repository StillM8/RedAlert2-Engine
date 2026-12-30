export class SelectNextUnitCmd {
    private reverse = false;
    constructor(
        private unitSelectionHandler: any,
        private mapPanningHelper: any,
        private cameraPan: any,
        private player: any,
        _world: any,
    ) {}
    setReverse(reverse: boolean): void {
        this.reverse = reverse;
    }
    execute(): void {
        const units = this.player.getOwnedObjects()
            .filter((obj: any) => obj.isUnit() && obj.owner === this.player &&
                obj.isSpawned && !obj.isDestroyed && !obj.isCrashing && !obj.isDisposed)
            .sort((a: any, b: any) => a.tile.dx +
                1000 * a.tile.dy -
                (b.tile.dx + 1000 * b.tile.dy) +
                0.1 * (b.position.subCell - a.position.subCell));
        if (!units.length) return;
        // Take the real current selection as the anchor for every invocation,
        // including a separately clicked single unit. A bounded circular walk
        // also handles wrap and units that the actual selection handler refuses.
        const current = this.unitSelectionHandler.getSelectedUnits()[0];
        const anchor = units.indexOf(current);
        const direction = this.reverse ? -1 : 1;
        const start = anchor >= 0 ? anchor : this.reverse ? units.length : -1;
        for (let offset = 1; offset <= units.length; offset++) {
            const index = (start + direction * offset + units.length) % units.length;
            const unit = units[index];
            if (!this.unitSelectionHandler.selectSingleUnit(unit)) continue;
            const selected = this.unitSelectionHandler.getSelectedUnits();
            if (selected.length !== 1 || selected[0] !== unit) continue;
            const tile = unit.tile;
            this.cameraPan.setPan(this.mapPanningHelper.computeCameraPanFromTile(tile.rx, tile.ry));
            return;
        }
    }
    // No persistent iterator or world subscription: ownership and position
    // are read from the live player on each key press.
    dispose(): void {}
}
