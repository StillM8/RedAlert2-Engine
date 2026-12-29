import { LocomotorType } from "@/game/type/LocomotorType";
import { DriveLocomotor } from "./DriveLocomotor";
import { FootLocomotor } from "./FootLocomotor";
import { MechLocomotor } from "./MechLocomotor";
import { Vector2 } from "@/game/math/Vector2";

/** A bounded, typed reconstruction contract for ordinary straight ground
 * movement. The older generic scalar tree cannot rebuild vector prototypes
 * or restore a locomotor after a displaced simulation has reached rest. */
export type GroundLocomotorKind = "drive" | "mech" | "foot";
function expectedKind(unit:any):GroundLocomotorKind|undefined {
    switch(unit?.rules?.locomotor){
        case LocomotorType.Vehicle:return "drive";
        case LocomotorType.Mech:return "mech";
        case LocomotorType.Infantry:return "foot";
    }
}
export function captureGroundLocomotorKind(unit:any,locomotor:any):GroundLocomotorKind|null|undefined {
    if(!locomotor)return null;
    const kind=expectedKind(unit);
    if(kind==="foot"&&locomotor.constructor===FootLocomotor)return kind;
    if(((kind==="drive"&&locomotor.constructor===DriveLocomotor)||(kind==="mech"&&locomotor.constructor===MechLocomotor))&&
        !(locomotor as any).moveOnCurve&&!(locomotor as any).steerCurve&&!(locomotor as any).lastPosition)return kind;
    // Curve graph, non-ground family, and unknown subclasses retain their
    // old descriptor, but an ordinary active task cannot claim this codec.
    return undefined;
}
export function rebuildGroundLocomotor(unit:any,live:any,game:any,kind:unknown,state:unknown):any {
    if(kind===null){
        if(state!==undefined)throw Error("Invalid absent locomotor state");
        return undefined;
    }
    if((kind!=="drive"&&kind!=="mech"&&kind!=="foot")||kind!==expectedKind(unit)||!state||typeof state!=="object"||Array.isArray(state))
        throw Error("Invalid ground locomotor checkpoint kind");
    const world=game??live?.game;
    if(!world)throw Error("Cannot restore ground locomotor: game context is unresolved");
    const p=state as any,vector=(v:any)=>v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&Object.keys(v).length===2;
    const allowed=(keys:string[])=>Object.keys(p).every(k=>keys.includes(k));
    if(kind==="foot"){
        if(!allowed(["currentMoveDirection","distanceToWaypoint","endPauseFrames"])||!vector(p.currentMoveDirection)||!vector(p.distanceToWaypoint)||
            !Number.isSafeInteger(p.endPauseFrames)||p.endPauseFrames<0||p.endPauseFrames>1)throw Error("Invalid foot locomotor checkpoint state");
        const m:any=new FootLocomotor(world);
        m.currentMoveDirection.set(p.currentMoveDirection.x,p.currentMoveDirection.y);
        m.distanceToWaypoint.set(p.distanceToWaypoint.x,p.distanceToWaypoint.y);
        m.endPauseFrames=p.endPauseFrames;return m;
    }
    const m:any=kind==="drive"?new DriveLocomotor(world):new MechLocomotor(world);
    const scalar=["currentSpeed","distanceTravelled","carryOverDistance"];
    if(!allowed(["hasMomentum","moveOnCurve","currentWaypointType","initialPosition","totalDistanceToTravel","speedMultiplier","ignoreAcceleration",...scalar])||
        typeof p.hasMomentum!=="boolean"||p.moveOnCurve!==false||p.speedMultiplier!==m.speedMultiplier||p.ignoreAcceleration!==m.ignoreAcceleration||
        scalar.some(k=>!Number.isFinite(p[k])||p[k]<0)||!Number.isSafeInteger(p.currentWaypointType)||p.currentWaypointType<0||p.currentWaypointType>4||
        (p.initialPosition!==undefined&&!vector(p.initialPosition))||(p.totalDistanceToTravel!==undefined&&(!Number.isFinite(p.totalDistanceToTravel)||p.totalDistanceToTravel<0))||
        (p.currentWaypointType!==0&&(p.initialPosition===undefined||p.totalDistanceToTravel===undefined)))throw Error("Invalid drive locomotor checkpoint state");
    m.hasMomentum=p.hasMomentum;m.currentWaypointType=p.currentWaypointType;
    scalar.forEach(k=>m[k]=p[k]);
    m.initialPosition=p.initialPosition!==undefined?new Vector2(p.initialPosition.x,p.initialPosition.y):undefined;
    m.totalDistanceToTravel=p.totalDistanceToTravel;
    return m;
}
