/** Exact path-node property identity. Ground path nodes can have a missing,
 * undefined or false onBridge member; canonical hashes distinguish those
 * shapes. Real bridge nodes must resolve to the same bridge on the tile. */
export type MovePathLayer = "absent" | "unset" | "null" | boolean | { id: number };
export function captureMovePathLayer(node: any): MovePathLayer {
    if (!Object.prototype.hasOwnProperty.call(node, "onBridge")) return "absent";
    const bridge = node.onBridge;
    if (bridge === undefined) return "unset";
    if (bridge === null) return "null";
    if (typeof bridge === "boolean") return bridge;
    if (!Number.isSafeInteger(bridge?.id) || bridge.id < 0) throw Error("Unresolved movement path bridge identity");
    return { id: bridge.id };
}
export function resolveMovePathNode(tile: any, layer: unknown, onBridge: boolean, occupation: any): any {
    if (!tile) throw Error("Cannot restore movement path node: tile is unresolved");
    if (layer === "absent" || layer === "unset" || layer === "null" || typeof layer === "boolean") {
        if (onBridge !== (layer === true)) throw Error("Invalid movement path layer flag");
        return layer === "absent" ? { tile } : { tile, onBridge: layer === "unset" ? undefined : layer === "null" ? null : layer };
    }
    if (!layer || typeof layer !== "object" || Array.isArray(layer) || Object.keys(layer).length!==1 || !Number.isSafeInteger((layer as any).id) || (layer as any).id < 0 || !onBridge)
        throw Error("Invalid movement path layer identity");
    const bridge = occupation?.getBridgeOnTile?.(tile);
    if (!bridge || bridge.id !== (layer as any).id || bridge.isDestroyed) throw Error("Cannot restore movement path bridge: identity is unresolved");
    return { tile, onBridge: bridge };
}
export function sameMovePathNode(a: any, b: any): boolean {
    return !!a && !!b && a.tile === b.tile && a.onBridge === b.onBridge &&
        Object.prototype.hasOwnProperty.call(a, "onBridge") === Object.prototype.hasOwnProperty.call(b, "onBridge");
}
