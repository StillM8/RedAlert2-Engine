import { describe,expect,test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { parseAresTunnelTypes,resolveAresTunnelType } from "@/extensions/ares/AresTunnelTypes";
describe("Ares declared tunnel types",()=>{
    test("normalizes list identifiers, integer slots and fractional maximum size",()=>{
        const types=parseAresTunnelTypes(new IniFile("[TunnelTypes]\n0=Route\n1=RoUtE\n2=Other\n3=Empty\n4=Absent\n[Route]\nPassengers=2\nMaxSize=2.5\n[Other]\nPassengers=-1\nMaxSize=-3\n[Empty]\nPassengers=0\nMaxSize=3"));
        expect([...types.keys()]).toEqual(["route","other","empty","absent"]);
        expect(types.get("route")).toEqual({name:"route",passengers:2,maxSize:2.5});
        expect(types.get("other")).toEqual({name:"other",passengers:0,maxSize:0});
        expect(types.get("absent")).toEqual({name:"absent",passengers:0,maxSize:0});
        const rules={aresBuilding:{tunnel:"ROUTE"}};
        expect(resolveAresTunnelType(rules,{aresTunnelTypes:types})).toEqual(types.get("route"));
        expect(resolveAresTunnelType({...rules,capturable:true},{aresTunnelTypes:types})).toBeUndefined();
        expect(resolveAresTunnelType({...rules,primary:"InvalidWeapon"},{aresTunnelTypes:types})).toBeUndefined();
        expect(resolveAresTunnelType({...rules,passengers:2},{aresTunnelTypes:types})).toBeUndefined();
        expect(resolveAresTunnelType({aresBuilding:{tunnel:"UNDECLARED"}},{aresTunnelTypes:types})).toBeUndefined();
    });
});
