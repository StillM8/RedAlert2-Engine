import type {laserStyleBattle} from "./NpatchLaserStyle";
import type {LaserStyleCase} from "./NpatchLaserStyleCases";
type Result=ReturnType<typeof laserStyleBattle>;

export function verifyLaserStyleCase(mode:LaserStyleCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    eq(r.fires,1);eq(r.finalHP,196);eq(r.trace.length,80);
    eq(r.emissions.length,1);
    const shot=r.emissions[0];
    eq({id:shot.id,tick:shot.tick,start:shot.start,end:shot.end,owner:shot.owner},{
        id:6,tick:28,start:[5760,0,5760],end:[7040,0,5760],owner:"Blue"});
    eq(r.presentation.length,1);
    const p=r.presentation[0],blue=[0,0,1],red=[1,0,0],green=[0,1,0];
    if(mode==="plain"){eq(p.visual,[]);eq(p.fade,[]);return;}
    if(mode==="bolt"){eq(p.visual,[{name:"fx_tesla",colors:[blue,blue,blue]}]);eq(p.fade,[]);return;}
    if(mode==="radbeam"){
        eq(p.visual,[{name:"fx_radbeam",colors:[blue],width:1,start:shot.start,end:shot.end,points:152}]);eq(p.fade,[]);return;
    }
    eq(p.visual,[{name:"fx_laser",colors:[mode==="green"?green:mode==="blue"?blue:mode==="house"?shot.houseRGB:red],
        width:8,start:shot.start,end:shot.end,points:4}]);
    eq(p.fade,[1,.75,1]);
}
