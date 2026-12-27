import {expect,test} from "bun:test";
import {runSensorPlacement} from "../helpers/NpatchSensorPlacement";
for(const [armed,plain] of [[true,false],[false,false],[false,true]]){
 test("B53 sensor placement circle uses authored SensorsSight independent of alternate radius: "+armed,()=>{
    const r=runSensorPlacement("extended-169",true,armed,false,plain);
    console.log("placement",JSON.stringify(r));
    expect(r.existingRadius).toBe(4);expect(r.existingGeometry).toBe(4);expect(r.near.radius).toBe(4);expect(r.near.existing).toBe(true);
    expect(r.far.radius).toBe(4);expect(r.far.existing).toBe(false);
    expect(r.previewUnchanged).toBe(true);expect(r.canceled).toEqual({visible:false,ring:null,existing:false});
    expect(r.paid).toBe(100);expect(r.placementEvents).toEqual([{name:"DETECTOR",x:23,y:21}]);
    expect(r.placed).toMatchObject({x:23,y:21,status:1,hp:200,value:100});
 });
}
test("stock and non-array placement retain authored fallback radius",()=>{
 for(const [edition,array] of [["none",true],["extended-169",false]] as const){
    const r=runSensorPlacement(edition,array);expect(r.existingRadius).toBe(2);expect(r.existingGeometry).toBe(2);expect(r.near.radius).toBe(2);expect(r.near.existing).toBe(false);
    expect(r.previewUnchanged).toBe(true);expect(r.placed).toMatchObject({status:1,value:100});
 }
});
test("explicit Antares existing circle override retains its prior value rather than being overwritten by sensor sight",()=>{
 const r=runSensorPlacement("extended-169",true,true,false,false,7);
 expect(r.existingRadius).toBe(7);expect(r.existingGeometry).toBe(7);
 expect(r.near.radius).toBe(2);expect(r.previewUnchanged).toBe(true);
});
