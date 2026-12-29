import type {eliteNavalLaunchBattle} from "./NpatchEliteNavalLaunch";
import type {EliteNavalLaunchCase} from "./NpatchEliteNavalLaunchCases";
type Result=ReturnType<typeof eliteNavalLaunchBattle>;
export function verifyEliteNavalLaunch(c:EliteNavalLaunchCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const {launcher,gauge,training}=r.ids,amount=c.earned??0;
    const finalRank=c.transition?2:c.earned??c.rank;
    const rank=(level:number)=>({level,xp:0});
    const weapons=(level:number)=>({primary:level===2?"SEARANKED":"SEAORDER",secondary:level===2&&!c.omittedElite?"DISPATCHELITE":"DISPATCH"});
    const children=(ids:number[])=>ids.map(id=>({id,name:"VIRTUALCHILD",owner:"Blue",spawned:false,limbo:true,rank:null}));
    const promotions=c.transition?[106]:amount===2?[15,19]:amount===1?[15]:[];
    const firstTick=c.transition?15:amount===2?23:amount===1?17:15;
    const secondTick=c.transition?108:firstTick+100;
    const thirdTick=213;
    const reloadedIds=c.transition?[10,12]:amount===2?[13,14]:amount===1?[11,12]:[9,10];
    const firstRank=c.transition?1:finalRank;
    const payload=(level:number)=>({rule:level===2?"ELITEWH":"NORMALWH",damage:level===2?29:13});
    const firstHp=200-payload(firstRank).damage,secondHp=firstHp-payload(finalRank).damage;
    const thirdHp=secondHp-payload(finalRank).damage;
    const finalTick=c.noSpawner?42:c.reloadLaunch?326:secondTick+113;
    const pending=(id:number,level:number)=>[{child:id,...payload(level),target:gauge}];
    eq(r.case,c.name);
    eq(r.ids,{launcher:4,gauge:3,training:Array.from({length:amount},(_,i)=>7+i)});
    eq(r.meta,{naval:true,underwater:true,owner:"Blue",gaugeOwner:"Amber",spawnType:"VIRTUALCHILD",spawnCount:2,
        ordinary:13,elite:29,normalWarhead:"NORMALWH",eliteWarhead:"ELITEWH"});
    eq(r.trace.length,finalTick);eq(r.trace.map(p=>p.tick),Array.from({length:finalTick},(_,i)=>i+1));
    eq(r.trace.every(p=>p.zone===2&&p.cell[0]===21&&p.cell[1]===22&&p.crewHp===300),true);
    eq(r.trace.every(p=>p.available===p.stored.length&&p.stored.every((s:any)=>s.name==="VIRTUALCHILD"&&
        !s.spawned&&s.limbo&&s.owner==="Blue"&&s.rank===null)),true);
    const liveRank=(t:number)=>c.rank+promotions.filter(p=>p<t).length;
    eq(r.trace.map(p=>p.rank),r.trace.map(p=>rank(liveRank(p.tick))));
    eq(r.trace.map(p=>({primary:p.primary,secondary:p.secondary})),r.trace.map(p=>weapons(liveRank(p.tick))));
    const phase=(name:string)=>r.phases.find(p=>p.name===name),view=(p:any)=>({tick:p.tick,rank:p.rank,hp:p.hp,
        stored:p.stored,pending:p.pending,primary:p.primary,secondary:p.secondary});
    const wanted=(tick:number,level:number,hp:number,ids:number[],q:any[]=[])=>({tick,rank:rank(level),hp,stored:children(ids),pending:q,...weapons(level)});
    eq(view(phase("initial")),wanted(0,c.rank,200,[5,6]));eq(view(phase("ready")),wanted(15,c.rank,200,[5,6]));
    eq(phase("initial").submerged,false);eq(phase("ready").submerged,true);
    const command=(tick:number,id?:number)=>id===undefined?{kind:"stop",tick,source:launcher}:{kind:"attack",tick,source:launcher,target:id};
    const actions:any[]=[],events:any[]=[];
    const fire=(tick:number,level:number,weapon:string,slot:number,id:number,spawner:boolean,ids:number[])=>
        ({kind:"fire",tick,source:launcher,rank:rank(level),weapon,slot,target:id,spawner,stored:ids});
    const impact=(tick:number,source:number,rule:string,gaugeHp:number,done:number)=>({kind:"impact",tick,source,
        name:source===launcher?"LAUNCHER":"VIRTUALCHILD",owner:"Blue",rule,gaugeHp,trainingHp:training.map((_,i)=>i<done?0:10)});
    const kill=(tick:number,i:number,from:number,gaugeHp:number,ids:number[])=>{
        events.push(fire(tick,from,weapons(from).primary,0,training[i],false,ids),
            {kind:"promotion",tick,level:from+1,rank:rank(from+1),...weapons(from+1),stored:ids,pending:[]},
            {kind:"kill",tick,id:training[i],owner:"Blue",source:launcher,weapon:weapons(from).primary},
            impact(tick,launcher,"TRAINWH",gaugeHp,i+1));
    };
    const launch=(tick:number,id:number,level:number,ids:number[],gaugeHp:number,done:number)=>{
        events.push({kind:"child",tick,id,type:"VIRTUALCHILD",owner:"Blue",rank:rank(level),
            ...payload(level),parent:launcher,pending:pending(id,level)},
            fire(tick,level,weapons(level).secondary,1,gauge,true,ids),
            {kind:"unspawn",tick:tick+87,id},impact(tick+87,id,payload(level).rule,gaugeHp,done));
    };
    if(!c.transition){
        for(let i=0;i<amount;i++){
            const t=i?19:15;actions.push(command(i?17:15,training[i]),command(t+1));
            kill(t,i,i,200,[5,6]);eq(view(phase("earned-"+(i+1))),wanted(t+2,i+1,200,[5,6]));
        }
        actions.push(command(amount===2?21:amount===1?17:15,gauge));
        eq(r.start,amount===2?21:amount===1?17:15);
    }else{
        actions.push(command(15,gauge),command(16,training[0]),command(107),command(108,gauge));
        eq(r.start,15);
    }
    if(c.noSpawner){
        events.push(fire(15,2,"DISPATCHELITE",1,gauge,false,[5,6]),impact(15,launcher,"DIRECTWH",193,0));
        actions.push(command(16));
        eq(view(phase("direct")),wanted(16,2,193,[5,6]));eq(view(phase("settled")),wanted(42,2,193,[5,6]));
        eq(r.trace.every(p=>p.pending.length===0&&p.available===2),true);
    }else{
        launch(firstTick,5,firstRank,[6],firstHp,c.transition?0:amount);
        eq(view(phase("first-child")),wanted(firstTick+1,firstRank,200,[6],pending(5,firstRank)));
        if(c.transition){
            kill(106,0,1,firstHp,[6,10]);
            eq(view(phase("promoted-after-launch")),wanted(107,2,firstHp,[6,10]));
        }
        launch(secondTick,6,finalRank,[reloadedIds[0]],secondHp,amount);
        eq(view(phase("second-child")),wanted(secondTick+1,finalRank,firstHp,[reloadedIds[0]],pending(6,finalRank)));
        actions.push(command(secondTick+1));
        eq(view(phase("impacts")),wanted(secondTick+88,finalRank,secondHp,reloadedIds));
        eq(view(phase("reloaded")),wanted(secondTick+88,finalRank,secondHp,reloadedIds));
        if(c.reloadLaunch){
            launch(thirdTick,13,2,[14],thirdHp,amount);actions.push(command(211,gauge),command(214));
            eq(view(phase("replacement-child")),wanted(214,2,secondHp,[14],pending(13,2)));
            eq(view(phase("replacement-impact")),wanted(301,2,thirdHp,[14,15]));
            eq(view(phase("reloaded-again")),wanted(301,2,thirdHp,[14,15]));
            eq(view(phase("settled")),wanted(326,2,thirdHp,[14,15]));
        }else eq(view(phase("settled")),wanted(finalTick,finalRank,secondHp,reloadedIds));
    }
    // The delayed game launch's actual recorded payload rule and
    // value persist while its child is in the manager's pending list.
    const pendingSamples=r.trace.flatMap(p=>p.pending);
    eq(pendingSamples.every(q=>{
        const event=events.find(e=>e.kind==="child"&&e.id===q.child);
        return !!event&&event.rule===q.rule&&event.damage===q.damage&&q.target===gauge;
    }),true);
    eq(r.commands,actions);eq(r.events,events);
    const expectedHp=(t:number)=>{
        const previous=events.filter(e=>e.kind==="impact"&&e.tick<t).at(-1);
        return previous?.gaugeHp??200;
    };
    eq(r.trace.map(p=>p.hp),r.trace.map(p=>expectedHp(p.tick)));
    eq(r.trace.map(p=>p.trainingHp),r.trace.map(p=>training.map((_,i)=>p.tick>promotions[i]?0:10)));
    eq(r.trace.map(p=>p.trainingAlive),r.trace.map(p=>training.map((_,i)=>p.tick<=promotions[i])));
    eq(r.trace.map(p=>p.kills),r.trace.map(p=>[promotions.filter(t=>t<p.tick).length,0]));
    eq(r.trace.map(p=>p.losses),r.trace.map(p=>[0,promotions.filter(t=>t<p.tick).length]));
    eq(r.trace.every(p=>p.score[0]===0&&p.score[1]===0),true);
}
