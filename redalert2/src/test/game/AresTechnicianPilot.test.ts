import {expect,test} from "bun:test";
import {technicianCases,technicianPilotSkirmish} from "@/test/helpers/AresTechnicianPilot";
for(const mode of technicianCases)test("authored technician pilot "+mode,()=>{
    const owner=mode==="blue"?"Blue":"Amber",side=mode==="blue"?"GDI":"Nod";
    const destructionOwner=mode==="captured"?"Blue":owner;
    const name=mode==="blue"||mode==="captured"?"BLUETECH":mode==="amber"?"AMBERTECH":mode==="override"?"OVERRIDE":"BASIC";
    const max=name==="BLUETECH"?120:name==="AMBERTECH"?80:name==="OVERRIDE"?60:100;
    const {trace,...result}=technicianPilotSkirmish(mode);
    expect(trace.length).toBeGreaterThan(30);
    if(process.env.RA2_TECHNICIAN_TRACE==="yes")console.log("TRACE",mode,JSON.stringify(trace));
    expect(result).toEqual({initial:{owner,zone:0,side},destructionOwner,
        pilots:mode==="no-survivor"?[]:[{type:name,owner:destructionOwner,health:mode==="stock"?max:max/2,max,owned:true,zone:0}],shots:1,deaths:1});
});
