import "../../src/setupThreeGlobal.ts";
import {runOrdinaryPaidPowerHealthScenario,type PowerHealthExpect,type PowerHealthMode} from "../../src/test/helpers/OrdinaryPaidPowerHealthScenario";

// The same assertions and ordinary game actions run in both Bun and Chromium.
// No Bun-only test harness, renderer hook, state injection, or installed assets.
const stringify=(v:any)=>JSON.stringify(v);
function assert(condition:boolean,actual:any,expected:any){
    if(!condition)throw Error(`Authored power fixture assertion: ${stringify(actual)} != ${stringify(expected)}`);
}
function matches(actual:any,expected:any):boolean{
    if(expected===null||typeof expected!=="object")return Object.is(actual,expected);
    if(actual===null||typeof actual!=="object")return false;
    return Object.keys(expected).every(key=>matches(actual[key],expected[key]));
}
const expect:PowerHealthExpect=actual=>({
    toBe(expected){assert(Object.is(actual,expected),actual,expected);},
    toEqual(expected){assert(stringify(actual)===stringify(expected),actual,expected);},
    toBeTruthy(){assert(Boolean(actual),actual,"truthy");},
    toBeUndefined(){assert(actual===undefined,actual,undefined);},
    toBeNull(){assert(actual===null,actual,null);},
    toHaveLength(expected){assert(actual?.length===expected,actual?.length,expected);},
    toMatchObject(expected){assert(matches(actual,expected),actual,expected);},
});
(window as any).runPaidPowerHealth=(mode:PowerHealthMode)=>runOrdinaryPaidPowerHealthScenario(mode,expect);
