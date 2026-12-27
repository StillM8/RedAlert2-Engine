import "@/setupThreeGlobal";
import { scriptedDestroyCases, scriptedDestroySkirmish } from "@/test/helpers/ScriptedDestroySkirmish";
import { tunnelSkirmish } from "@/test/helpers/AresTunnelSkirmish";
(window as any).runScriptedDestroy=()=>({
    stock:Object.fromEntries(scriptedDestroyCases.map(mode=>[mode,scriptedDestroySkirmish(mode)])),
    tunnel:tunnelSkirmish("land-loss"),
});
