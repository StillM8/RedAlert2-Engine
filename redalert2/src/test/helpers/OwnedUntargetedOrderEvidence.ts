/** Exact current engine replay-layout witness for a normal local untargeted
 * action, such as DeploySelected on the authored MCV or occupied reactor.
 * No simulation state mutation, hidden target information or native codec. */
interface UntargetedBinding {
    playerId:number; minimumTick:number; actorId:number; selectionAction:number; orderAction:number; order:number;
}
export function findOwnedUntargetedOrderTick(records:readonly any[], binding:UntargetedBinding):number|undefined {
    let selectedAt:number|undefined;
    for(const r of records){
        if(r.playerId!==binding.playerId||!Number.isSafeInteger(r.tick)||r.tick<binding.minimumTick||!(r.data instanceof Uint8Array))continue;
        if(r.actionType===binding.selectionAction){
            const d=new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength);
            selectedAt=r.data.byteLength===4&&d.getUint32(0,true)===binding.actorId?r.tick:undefined;
        }else if(r.actionType===binding.orderAction&&selectedAt===r.tick&&r.data.byteLength===2&&
                 r.data[0]===binding.order&&r.data[1]===0)return r.tick;
    }
}
