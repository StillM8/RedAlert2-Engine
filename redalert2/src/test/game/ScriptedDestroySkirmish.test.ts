import {describe,test} from "bun:test";
import {scriptedDestroyCases,scriptedDestroySkirmish} from "../helpers/ScriptedDestroySkirmish";
import {assertScriptedDestroy} from "../helpers/ScriptedDestroyAssertions";
describe("Retail scripted destruction, real map triggers and normal EventsApi",()=>{
    for(const mode of scriptedDestroyCases)test(mode,()=>assertScriptedDestroy(mode,scriptedDestroySkirmish(mode)),30000);
});
