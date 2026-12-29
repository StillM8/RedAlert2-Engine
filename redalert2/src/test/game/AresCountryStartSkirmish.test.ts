import {describe,expect,test} from "bun:test";
import {StartingUnitsGenerator} from "@/game/StartingUnitsGenerator";
import {BuildStatus} from "@/game/gameobject/Building";
import {countryStartSkirmish as run} from "../helpers/AresCountryStartSkirmish";
describe("Ares per-country skirmish starting forces",()=>{
    test("first owner-eligible yard replaces only the requesting house's MCV, completes buildup",()=>{
        const s=run("StartInMultiplayer.WithConst=yes","","",0,"3x3",true);
        expect(s.blue.yards).toEqual([{name:"INDIGOHQ",rx:18,ry:18,status:BuildStatus.Ready}]);
        expect(s.soldYardEnded).toBe(true); expect(s.blue.units).toEqual([]); expect(s.blue.defeated).toBe(false);
        expect(s.amber.units).toEqual(["VAN"]); expect(s.amber.yards).toEqual([]);
    });
    test("one-cell yards stay on the waypoint and both players can choose their own",()=>{
        const s=run("StartInMultiplayer.WithConst=yes","StartInMultiplayer.WithConst=yes","",0);
        expect(s.blue.yards[0]).toEqual({name:"INDIGOHQ",rx:19,ry:19,status:BuildStatus.Ready});
        expect(s.amber.yards[0]).toEqual({name:"OCHREHQ",rx:26,ry:26,status:BuildStatus.Ready});
    });
    test("requesting a yard with no eligible BuildConst does not silently grant a vehicle",()=>{
        expect(()=>run("StartInMultiplayer.WithConst=yes","","[AI]\nBuildConst=OCHREHQ",0)).toThrow(/BuildConst.*Indigo/);
    });
    test("explicit rosters bypass normal unit Owner/TechLevel/Allowed filters only for that house",()=>{
        const s=run("StartInMultiplayer.Types=RUNNER","");
        expect(s.blue.units).toEqual(["RUNNER","RUNNER","RUNNER","VAN"]);
        expect(s.amber.units).toEqual(["MECHANIC","MECHANIC","VAN"]);
    });
    test("<none> disables that country's extras, leaving its base unit and the other's own roster",()=>{
        const s=run("StartInMultiplayer.Types=<none>","");
        expect(s.blue.units).toEqual(["VAN"]);expect(s.amber.units).toEqual(["MECHANIC","MECHANIC","VAN"]);
    });
    test("fixed cost scales both different pools; unsupported building/aircraft are not starting troops",()=>{
        const s=run("StartInMultiplayer.Types=INDIGOHQ,RUNNER","","StartInMultiplayerUnitCost=150");
        expect(s.blue.units).toEqual([...Array(6).fill("RUNNER"),"VAN"]);
        expect(s.amber.units).toEqual([...Array(3).fill("MECHANIC"),"VAN"]);
    });
    test("a fixed zero budget starts no extras for either country",()=>{
        const s=run("StartInMultiplayer.Types=RUNNER","","StartInMultiplayerUnitCost=0");
        expect(s.blue.units).toEqual(["VAN"]); expect(s.amber.units).toEqual(["VAN"]);
    });
    test("an explicitly listed vehicle-only pool receives its entire funded allocation",()=>{
        const s=run("StartInMultiplayer.Types=VAN","StartInMultiplayer.Types=<none>","StartInMultiplayerUnitCost=200",3);
        expect(s.blue.units).toEqual(["VAN","VAN","VAN","VAN"]); expect(s.amber.units).toEqual(["VAN"]);
    });
    test("an implicit vehicle-only country's allocation is not cut to two thirds",()=>{
        const unit={name:"CAR",cost:100,hasOwner:()=>true,isAvailableTo:()=>true};
        expect(StartingUnitsGenerator.generate(3,["CAR"],[unit],"house")[0].count).toEqual(3);
    });
    test("the inferred cost rounds once before applying the unit-count multiplier",()=>{
        const unit=(name:string,cost:number,house:string)=>({name,cost,hasOwner:(h:string)=>h===house,isAvailableTo:()=>true});
        const pool=[unit("M",100,"blue"),unit("N",100,"amber"),unit("O",101,"amber")];
        expect(StartingUnitsGenerator.generate(1,[],pool,"blue")[0].count).toEqual(1);
    });
    test("WithConst alone does not discard ordinary additional units",()=>{
        const s=run("StartInMultiplayer.WithConst=yes","","");
        expect(s.blue.units).toEqual(["MECHANIC","MECHANIC"]);
        expect(s.blue.yards).toHaveLength(1);
    });
});
