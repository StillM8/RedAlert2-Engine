/** Match an ordinary project replay queue-add record exactly. This is the
 * existing 9-byte engine UpdateQueueAction layout, not native/retail traffic.
 * The witness belongs to the actual local player, requested queue/type/index,
 * one-unit Add action and admission tick; an AI/wrong cameo cannot qualify. */
export interface OwnedQueueAdmissionBinding {
    playerId: number; minimumTick: number; actionType: number;
    queueType: number; updateType: number; technoIndex: number; objectType: number;
    quantity: number;
}
export function findOwnedQueueAdmissionTick(records: readonly any[], binding: OwnedQueueAdmissionBinding): number | undefined {
    for (const record of records) {
        if (record.playerId !== binding.playerId || record.actionType !== binding.actionType ||
            !Number.isSafeInteger(record.tick) || record.tick < binding.minimumTick) continue;
        const data=record.data;
        if (!(data instanceof Uint8Array) || data.byteLength !== 9 ||
            data[0] !== binding.queueType || data[1] !== binding.updateType || data[6] !== binding.objectType) continue;
        const bytes=new DataView(data.buffer,data.byteOffset,data.byteLength);
        if (bytes.getUint32(2,true) === binding.technoIndex && bytes.getUint16(7,true) === binding.quantity) return record.tick;
    }
}
