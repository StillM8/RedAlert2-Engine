import { describe, expect, test } from "bun:test";
import { massSelectSkirmish } from "@/test/helpers/AresMassSelectSkirmish";

describe("authored Ares rectangle selection",()=>{
    const result=massSelectSkirmish();
    const selected=(...names:string[])=>({accepted:true,selected:names.sort(),overlayRemoved:true});
    const empty={accepted:false,selected:[],overlayRemoved:true};
    for(const name of ["PACKED","WIDE","STATIC"]){test(`${name} joins a solitary box`,()=>expect(result.single[name]).toEqual(selected(name)));}
    for(const name of ["LOCKED","BIG","HOUSE","HIDDEN","ENEMY"]){test(`${name} is not mass selectable`,()=>expect(result.single[name]).toEqual(empty));}
    test("mixed selection and reversed drag include default/explicit eligible buildings only",()=>{
        const group=selected("PACKED","WIDE","STATIC","MECHANIC");
        expect(result.all).toEqual(group);expect(result.reversed).toEqual(group);
    });
    test("shift box adds the default; excluded building does not change the selection",()=>{
        expect(result.infantry).toEqual(selected("MECHANIC"));expect(result.added).toEqual(selected("MECHANIC","PACKED"));
        expect(result.ignored).toEqual({accepted:false,selected:["MECHANIC","PACKED"],overlayRemoved:true});
    });
    test("ordinary group Move unpacks only eligible buildings, with real morph events",()=>{
        expect(result.converted).toEqual(["PACKED","WIDE"]);
        expect(result.remained).toEqual(["BIG","ENEMY","HIDDEN","HOUSE","LOCKED","STATIC"]);
        expect(result.vehicles.map(v=>[v.source,v.spawned]).sort()).toEqual([["PACKED",true],["WIDE",true]]);
        expect(result.morphed.map(m=>[m.from,m.to,m.owner]).sort()).toEqual([["PACKED","VAN","Blue"],["WIDE","VAN","Blue"]]);
    });
    test("explicit no does not prohibit direct individual selection",()=>expect(result.explicitClick).toEqual(["LOCKED"]));
});
