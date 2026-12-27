import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {paidCashCheckpoint,primePaidCashCheckpoint} from "@/test/helpers/AuthoredPaidCashCheckpoint";

test("a fresh binary save restores captured recurring income and actual separately priced paid tickets without reissuing production",()=>{
    const live=paidCashCheckpoint();let cold:ReturnType<typeof paidCashCheckpoint>|undefined;
    try{
        const refund=primePaidCashCheckpoint(live),atSave=live.state();
        expect(atSave).toMatchObject({sourceOwner:"Blue",plantPresent:false,prices:[120,200],scouts:[]});
        expect(refund).toBe(50);expect(atSave.income.cooldown).toBeGreaterThan(0);expect(atSave.queue.items[0].creditsSpent).toBeGreaterThan(0);
        const orders=live.replay.actionRecords.length;
        const saved=new Replay();saved.unserialize(live.snapshot());cold=paidCashCheckpoint(saved);cold.step(saved.finishedTick);
        expect(cold.state()).toEqual(atSave);
        let previous=atSave.income.cooldown,payoutAfter=false;
        for(let n=0;n<1000&&live.state().scouts.length<2;n++){
            live.step();cold.step();const value=live.state();expect(cold.state()).toEqual(value);
            if(value.income.cooldown>previous)payoutAfter=true;previous=value.income.cooldown;
        }
        live.step(3);cold.step(3);expect(cold.state()).toEqual(live.state());expect(payoutAfter).toBe(true);
        expect(cold.state().prices).toEqual([]);expect(cold.state().scouts.map(s=>s.paid).sort((a,b)=>a-b)).toEqual([120,200]);
        expect(live.state().credits).toBe(1000+refund+live.payouts.reduce((sum,p)=>sum+p.amount,0)-320);
        expect(live.replay.actionRecords.length).toBe(orders);
    }finally{live.dispose();cold?.dispose();}
},45000);
