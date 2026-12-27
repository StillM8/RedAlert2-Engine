import type {buildLimitQueueSkirmish,QueueCase} from "./PhobosBuildLimitQueue";

export function summarizeQueueGroup(result:ReturnType<typeof buildLimitQueueSkirmish>){
    const read=(s:typeof result.after|undefined)=>s?{
        available:s.available,owned:s.owned,credits:s.credits,status:s.status,
        queue:s.queue.map(i=>[i.name,i.quantity,i.paid,i.price,i.progress])
    }:null;
    return {
        admitted:read(result.admitted),before:read(result.before),
        captured:read(result.captured),settled:read(result.settled),after:read(result.after),
        reopened:read(result.reopened),fresh:read(result.fresh),
        events:result.beforeReopenEvents.map(e=>[e.name,e.owner,e.tick]),
        finalEvents:result.events.map(e=>[e.name,e.owner,e.tick]),
        cancelled:result.cancelled,failedPlacements:result.failedPlacements
    };
}
const unit=(name:string,q:number,paid:number)=>[name,q,paid,100,paid/100];
const read=(available:boolean,owned:number,credits:number,status:number,queue:(string|number)[][]=[])=>({available,owned,credits,status,queue});
export function expectedQueueGroup(mode:QueueCase){
    const building=mode.endsWith("ready"),name=building?"POST":"SCOUT";
    const q=mode==="room"||mode==="bulk"?2:["partial","ready","stock-ready","ordinary","weighted"].includes(mode)?1:3;
    const initialQueue=(paid:number)=>
        mode==="mixed"?[unit("SCOUT",3,paid),unit("OTHER",1,0)]:
        mode==="multi-record"?[unit("SCOUT",1,paid),unit("OTHER",1,0),unit("SCOUT",2,0)]:
        [unit(name,q,paid)];
    const cancelled=mode==="partial"||mode==="ready",reserve=mode==="room"||mode==="weighted";
    const didCapture=!["bulk","ordinary","mixed","multi-record"].includes(mode);
    const captureQueue=cancelled?[]:
        reserve?[unit(name,1,59)]:
        initialQueue(building?100:didCapture?59:20);
    const settledQueue=cancelled?[]:
        reserve?[unit(name,1,68)]:
        initialQueue(building?100:didCapture?68:29);
    const cap=read(!cancelled,0,cancelled?1000:building?900:didCapture?941:980,cancelled?0:building?3:1,captureQueue);
    const settled=read(!cancelled,0,cancelled?1000:building?900:didCapture?932:971,cancelled?0:building?3:1,settledQueue);
    const produced=cancelled?[]:
        mode==="stock-ready"?[["POST","Blue",120]]:
        mode==="stock-partial"?[["SCOUT","Blue",94],["SCOUT","Blue",148],["SCOUT","Blue",202]]:
        mode==="bulk"?[["SCOUT","Blue",94],["SCOUT","Blue",148]]:
        mode==="mixed"?[["SCOUT","Blue",94],["SCOUT","Blue",148],["SCOUT","Blue",202],["OTHER","Blue",256]]:
        mode==="multi-record"?[["SCOUT","Blue",94],["OTHER","Blue",148],["SCOUT","Blue",202]]:
        [["SCOUT","Blue",94]];
    const owned=produced.filter(e=>e[0]===name).length,credits=1000-produced.length*100;
    const after=read(mode.startsWith("stock"),owned,credits,0);
    const hasRelease=["partial","ready","room","weighted"].includes(mode);
    const reopened=hasRelease?read(mode!=="weighted",owned,credits+50,0):null;
    const hasFresh=hasRelease&&mode!=="weighted",fresh=hasFresh?read(false,owned+1,credits-50,0):null;
    const freshTick=mode==="partial"?162:mode==="ready"?191:180;
    return {
        admitted:read(true,0,999,1,initialQueue(1)),
        before:read(true,0,building?900:980,building?3:1,initialQueue(building?100:20)),
        captured:cap,settled,after,reopened,fresh,events:produced,
        finalEvents:hasFresh?[...produced,[name,"Blue",freshTick]]:produced,
        cancelled:mode==="partial"?[{tick:71,paid:57,creditsBeforeRefund:943}]:
            mode==="ready"?[{tick:114,paid:100,creditsBeforeRefund:900}]:[],
        failedPlacements:mode==="ready"?[{name:"POST",owner:"Blue",tick:120}]:[]
    };
}
