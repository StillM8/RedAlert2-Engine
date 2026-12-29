import type {layeredPipBattle} from "./NpatchLayeredPips";
import type {PipLayerCase} from "./NpatchLayeredPipCases";
type Result=ReturnType<typeof layeredPipBattle>;
const frame=(file:string,indices:number[])=>indices.map(index=>({file,index}));
const colors:Record<string,number[]>={"pips2:0":[40,40,40],"pips2:2":[252,252,0],"pips2:3":[0,252,0],
    "pips2:4":[252,0,0],"pips2:5":[0,0,252],"pips:6":[64,64,64],"pips:7":[252,252,252]};
export function compareLayeredPipGameplay(a:Result,b:Result,eq:(a:unknown,b:unknown)=>void){
    eq(a.effective,b.effective);eq(a.ids,b.ids);eq(a.trace,b.trace);eq(a.events,b.events);
    eq(a.phases.map(p=>({label:p.label,logical:p.logical})),b.phases.map(p=>({label:p.label,logical:p.logical})));
}
export function verifyLayeredPips(c:PipLayerCase,r:Result,eq:(a:unknown,b:unknown)=>void,pixels=false){
    eq(r.effective,{rawPip:c.effective[0],rawOccupyPip:c.effective[1],
        hasPip:c.effective[0]!==null,hasOccupyPip:c.effective[1]!==null,typed:c.color,
        strength:90,points:19,rawSpeed:7,speed:17.92,sight:7,cost:110});
    const {rider,guide,carrier,shelter}=r.ids;
    eq(r.ids,{rider:4,guide:5,carrier:6,shelter:3});eq(r.trace.length,375);
    const expected=[
        {label:"empty",tick:25,cargo:[],garrison:[],load:[0,0,0,0],occupy:[]},
        {label:"first-cargo",tick:51,cargo:[rider],garrison:[],load:[c.frame,0,0,0],occupy:[]},
        {label:"both-cargo",tick:99,cargo:[rider,guide],garrison:[],load:[c.frame,2,2,0],occupy:[]},
        {label:"unloaded",tick:126,cargo:[],garrison:[],load:[0,0,0,0],occupy:[]},
        {label:"first-garrison",tick:182,cargo:[],garrison:[rider],load:[0,0,0,0],occupy:[7,6,6]},
        {label:"both-garrison",tick:256,cargo:[],garrison:[rider,guide],load:[0,0,0,0],occupy:[7,7,6]},
        {label:"evacuated",tick:267,cargo:[],garrison:[],load:[0,0,0,0],occupy:[]},
        {label:"reboarded",tick:375,cargo:[rider],garrison:[],load:[c.frame,0,0,0],occupy:[]},
    ];
    eq(r.phases.length,expected.length);
    for(let i=0;i<expected.length;i++){
        const p=r.phases[i],w=expected[i],s=p.logical;
        eq({label:p.label,tick:s.tick,cargo:s.cargo,garrison:s.garrison},{label:w.label,tick:w.tick,cargo:w.cargo,garrison:w.garrison});
        eq(s.owner,"Blue");
        eq(s.people.map(u=>({id:u.id,spawned:u.spawned,hp:u.hp,owner:u.owner,pip:u.pip})),[
            {id:rider,spawned:!w.cargo.includes(rider)&&!w.garrison.includes(rider),hp:90,owner:"Blue",pip:c.color},
            {id:guide,spawned:!w.cargo.includes(guide)&&!w.garrison.includes(guide),hp:60,owner:"Blue",pip:1},
        ]);
        const cargo=frame("pips2",w.load),garrison=frame("pips",w.occupy);
        eq(p.visual.cargo.frames,cargo);eq(p.visual.cargo.visible,true);
        // Existing generic occupation indicator ONLY: the raw authored
        // OccupyPip is retained but custom symbolic art is not supported.
        eq(p.visual.garrison.frames,garrison);eq(p.visual.garrison.visible,garrison.length>0);
        if(pixels){
            eq(p.visual.cargo.pixels,cargo.map(f=>colors[f.file+":"+f.index]));
            eq(p.visual.garrison.pixels,garrison.length?garrison.map(f=>colors[f.file+":"+f.index]):undefined);
        }
    }
    eq(r.events,[
        {kind:"transport",tick:49,host:carrier},{kind:"enter",tick:49,host:carrier,person:rider},
        {kind:"transport",tick:97,host:carrier},{kind:"enter",tick:97,host:carrier,person:guide},
        {kind:"spawn",tick:99,person:guide},{kind:"unload",tick:99,host:carrier},
        {kind:"spawn",tick:115,person:rider},{kind:"unload",tick:115,host:carrier},
        {kind:"enter",tick:180,host:shelter,person:rider},{kind:"enter",tick:254,host:shelter,person:guide},
        {kind:"spawn",tick:256,person:rider},{kind:"spawn",tick:256,person:guide},{kind:"evacuate",tick:256,host:shelter},
        {kind:"transport",tick:373,host:carrier},{kind:"enter",tick:373,host:carrier,person:rider},
    ]);
}
