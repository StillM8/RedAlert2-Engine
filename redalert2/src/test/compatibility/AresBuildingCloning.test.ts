import {describe,expect,test} from "bun:test";
import {ObjectType} from "@/engine/type/ObjectType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {BuildStatus} from "@/game/gameobject/Building";
import {getAresCloneSources} from "@/extensions/ares/AresCloning";

function setup(type=FactoryType.InfantryType,naval=false) {
    const owner={buildings:[] as any[]};
    const create=(name:string, rules={}, flags={})=>{
        const building={name,owner,rules,isSpawned:true,buildStatus:BuildStatus.Ready,...flags};
        owner.buildings.push(building);return building;
    };
    const factory=create("Factory",{factory:type,naval});
    create("Vat",{cloning:true});
    create("Land",{aresBuilding:{cloningFacility:true},naval:false});
    create("Sea",{aresBuilding:{cloningFacility:true},naval:true});
    create("Plain");
    create("OtherFactory",{factory:type,aresBuilding:{cloningFacility:true}});
    create("Down",{cloning:true},{buildStatus:BuildStatus.BuildDown});
    create("Lost",{cloning:true},{isSpawned:false});
    const product={type:type===FactoryType.InfantryType?ObjectType.Infantry:ObjectType.Vehicle,cloneable:true};
    return {factory,product};
}
const names=(values:any[])=>values.map(v=>v.name);
describe("Ares exact clone-source selection",()=>{
    test("default infantry uses only ready vats, not vehicle cloning facilities",()=>{
        const {factory,product}=setup();
        expect(names(getAresCloneSources(factory,product))).toEqual(["Vat"]);
    });
    test("default land and naval products use only their same-naval clone facilities",()=>{
        for(const [type,naval,source] of [[FactoryType.UnitType,false,"Land"],[FactoryType.NavalUnitType,true,"Sea"]] as const){
            const {factory,product}=setup(type,naval);
            expect(names(getAresCloneSources(factory,product))).toEqual([source]);
        }
    });
    test("explicit sources replace both defaults and do not require a cloning marker",()=>{
        const {factory,product}=setup();
        expect(names(getAresCloneSources(factory,{...product,clonedAt:["pLaIn","OtherFactory","Sea","Plain"]}))).toEqual(["Sea","Plain"]);
    });
    test("Cloneable=no suppresses all sources and explicit none denotes defaults",()=>{
        const {factory,product}=setup();
        expect(getAresCloneSources(factory,{...product,cloneable:false,clonedAt:["Plain"]})).toEqual([]);
        expect(names(getAresCloneSources(factory,{...product,clonedAt:["<none>"]}))).toEqual(["Vat"]);
    });
    test("cloning vats cannot themselves source a paid production event",()=>{
        const {factory,product}=setup();
        factory.rules.cloning=true;
        expect(getAresCloneSources(factory,product)).toEqual([]);
    });
});
