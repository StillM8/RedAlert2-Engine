import {AnimationType} from "@/engine/renderable/entity/building/AnimationType";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import type {RoofCase,factoryRoofBattle} from "./NpatchFactoryRoof";
type Result=ReturnType<typeof factoryRoofBattle>;

export function verifyRoofCase(mode:RoofCase,r:Result,eq:(actual:unknown,want:unknown)=>void){
    const ground=mode.startsWith("ground"),away=mode!=="continuous"&&mode!=="stock-continuous"&&mode!=="ground-continuous";
    const {delivered,released,trace}=r;
    eq(r.height,3);
    eq(r.births,[{tick:delivered-1,id:6,paid:true,owner:"Blue",price:120,spent:120,credits:880}]);
    eq(delivered,100);eq(released,ground?129:133);
    eq(trace.length,released+8);
    const active=trace.filter(s=>s.world.status===FactoryStatus.Delivering),rest=trace.filter(s=>s.world.status===FactoryStatus.Idle);
    eq(active.length,released-delivered);
    eq(active.every(s=>s.world.member===6&&s.world.unit?.spawned&&s.world.credits===880),true);
    eq(active.every(s=>s.visual.type===(ground?AnimationType.FACTORY_DEPLOYING:AnimationType.FACTORY_ROOF_DEPLOYING)&&
        !s.visual.main&&(ground?s.visual.door:s.visual.roof).every(x=>x.visible&&x.meshes>0&&x.frame===x.renderFrame)&&
        (ground?s.visual.roof:s.visual.door).every(x=>!x.visible)),true);
    eq([...new Set(active.map(s=>(ground?s.visual.door:s.visual.roof)[0].frame))].sort((a,b)=>a-b),[1,2,3,4,5]);
    eq(rest.every(s=>s.visual.type===AnimationType.IDLE&&s.visual.main&&s.world.member===null&&
        [...s.visual.roof,...s.visual.door].every(x=>!x.visible)),true);
    const birth=trace.find(s=>s.world.tick===delivered)!,release=trace.find(s=>s.world.tick===released)!;
    eq(birth.world.unit.elevation,0);eq(release.world.unit.elevation>=r.height,!ground);
    eq(release.world.unit.spawned,true);
    eq(trace.some(s=>!s.visible),away);
    const expectedVisible=(t:number)=>!away || (mode==="return-during"
        ? t<=delivered||t>delivered+3
        : t<=45||t>released);
    eq(trace.every(s=>s.visible===expectedVisible(s.world.tick)),true);
    eq(trace.every(s=>s.visible?Math.abs(s.project[0])<.05&&Math.abs(s.project[1])<.05:Math.abs(s.project[1])>3),true);
}
export function compareRoofCases(base:Result,other:Result,eq:(actual:unknown,want:unknown)=>void){
    eq(other.trace.map(s=>s.world),base.trace.map(s=>s.world));
    eq(other.trace.map(s=>s.visual),base.trace.map(s=>s.visual));
}
