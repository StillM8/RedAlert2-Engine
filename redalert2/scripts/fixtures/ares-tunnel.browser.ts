import "@/setupThreeGlobal";
import { tunnelSkirmish,tunnelCases } from "@/test/helpers/AresTunnelSkirmish";
(window as any).runTunnel=()=>Object.fromEntries(tunnelCases.map(mode=>[mode,tunnelSkirmish(mode)]));
