import type {dominatorScoreBattle} from "./NpatchDominatorScore";
import type {DominatorScoreCase,House} from "./NpatchDominatorScoreCases";
type Result=ReturnType<typeof dominatorScoreBattle>;
const houses=["Blue","Amber","Azure"] as const;
const names=[...houses,"@@NEUTRAL@@"] as const;
const ally=(a:House,b:House)=>a===b||(a!=="Amber"&&b!=="Amber");
export function verifyDominatorScore(c:DominatorScoreCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    eq(r.case,c.name);eq(r.caster,c.caster);eq(r.local,"Blue");eq(r.allies,[true,false]);
    eq(r.meta,{damage:c.nonlethal?20:250,warhead:"DOMWH",spread:1.5,
        affectsOwner:c.mask!=="enemy-only",affectsAllies:c.mask!=="enemy-only",affectsEnemies:c.mask!=="no-enemy",
        providers:houses.map((owner,i)=>({id:4+i,owner,rule:"DOMINATOR"})),sourceType:7});
    eq(r.trace.length,113);eq(r.trace.map(p=>p.tick),Array.from({length:113},(_,i)=>i+1));
    eq(r.phases.map(p=>[p.name,p.tick,p.active,p.effectOwner]),[
        ["initial",0,false,null],["ready",27,false,null],["launched",28,true,c.caster],["impact",73,false,null],["settled",113,false,null],
    ]);
    eq(r.trace.filter(p=>p.active).map(p=>p.tick),Array.from({length:45},(_,i)=>28+i));
    eq(r.trace.every(p=>p.effectOwner===(p.active?c.caster:null)),true);
    const charges=(tick:number)=>houses.map(name=>{
        const used=name===c.caster&&tick>=28;
        const remaining=tick<27?27-tick:used&&tick<54?54-tick:0;
        return {name,status:remaining>0?0:2,charge:remaining,budget:27,shots:used?1:0};
    });
    eq(r.phases[0].sw,charges(0));eq(r.trace.every(p=>JSON.stringify(p.sw)===JSON.stringify(charges(p.tick))),true);
    const specs=[
        {id:7,name:"MARK",owner:c.victim,points:37,hp:200,cell:[24,23]},
        {id:8,name:"ANNEX",owner:c.victim,points:91,hp:140,cell:[25,23]},
        {id:9,name:"KEEP",owner:c.victim,points:500,hp:600,cell:[24,22]},
        {id:10,name:"OUTSIDE",owner:c.victim,points:19,hp:100,cell:[28,23]},
        ...(c.mixed?[{id:11,name:"OWNWATCH",owner:"Azure" as House,points:61,hp:200,cell:[24,24]},
            {id:12,name:"ALLYWATCH",owner:"Blue" as House,points:73,hp:200,cell:[23,23]}]:[]),
    ];
    const affected=(owner:House)=>c.mask==="enemy-only"?!ally(c.caster,owner):c.mask==="no-enemy"?ally(c.caster,owner):true;
    const finalHp=(s:typeof specs[number])=>s.id===10||!affected(s.owner)?s.hp:Math.max(0,s.hp-(c.nonlethal?20:250));
    const state=(s:typeof specs[number],hp:number)=>({...s,hp,
        destroyed:hp===0,spawned:hp>0,present:hp>0,belongs:houses.map(h=>hp>0&&h===s.owner),onTile:hp>0});
    const initial=specs.map(s=>state(s,s.hp)),final=specs.map(s=>state(s,finalHp(s)));
    eq(r.phases[0].subjects,initial);eq(r.phases[1].subjects,initial);eq(r.phases[2].subjects,initial);
    eq(r.phases[3].subjects,final);eq(r.phases[4].subjects,final);
    eq(r.trace.slice(0,72).map(p=>p.subjects),Array.from({length:72},()=>initial));
    const providers=houses.map((_,i)=>({id:4+i,hp:1000,spawned:true}));
    eq(r.trace.every(p=>JSON.stringify(p.providers)===JSON.stringify(providers)),true);
    const ledger=names.map(name=>({name,score:0,buildingsKilled:0,buildingsLost:0,kills:0,losses:0,credits:1000}));
    const cloneLedger=()=>ledger.map(p=>({...p}));
    const zero=cloneLedger();
    eq(r.phases[0].players,zero);eq(r.phases[1].players,zero);eq(r.phases[2].players,zero);
    const events:any[]=[
        ...houses.map(owner=>({kind:"ready",tick:26,owner})),
        {kind:"launch",tick:27,owner:c.caster,cell:[24,23],rule:"DOMINATOR"},
        {kind:"anim",tick:27,owner:c.caster,name:"SYNTHCLOUD"},
        {kind:"ready",tick:53,owner:c.caster},
        {kind:"anim",tick:72,owner:c.caster,name:"SYNTHPULSE"},
        {kind:"anim",tick:72,owner:c.caster,name:"IONRING"},
    ];
    // Actual radial impact order is center, lower neighbor, right neighbor,
    // left neighbor for the authored ordinary footprint; only lethal
    // eligible objects enter the ordinary scored destroy/unspawn path.
    for(const id of [7,11,8,12]){
        const s=specs.find(x=>x.id===id);
        if(!s||finalHp(s)!==0)continue;
        const killer=ledger.find(x=>x.name===c.caster)!,victim=ledger.find(x=>x.name===s.owner)!;
        killer.buildingsKilled++;killer.kills++;victim.buildingsLost++;victim.losses++;
        if(!ally(c.caster,s.owner))killer.score+=s.points;
        events.push({kind:"destroy",tick:72,id:s.id,name:s.name,owner:s.owner,points:s.points,player:c.caster,
            actor:null,weapon:null,ledger:cloneLedger()},{kind:"unspawn",tick:72,id:s.id});
    }
    events.push({kind:"impact",tick:72,owner:c.caster,actor:null,cell:[24,23],ledger:cloneLedger()});
    eq(r.events,events);eq(r.phases[3].players,ledger);eq(r.phases[4].players,ledger);
    eq(r.trace.slice(0,72).every(p=>JSON.stringify(p.players)===JSON.stringify(zero)),true);
    eq(r.trace.slice(72).every(p=>JSON.stringify(p.players)===JSON.stringify(ledger)),true);
    eq(r.trace.slice(72).map(p=>p.subjects),Array.from({length:41},()=>final));
    eq(r.trace.slice(72).every(p=>JSON.stringify(p.events)===JSON.stringify(events)),true);
}
