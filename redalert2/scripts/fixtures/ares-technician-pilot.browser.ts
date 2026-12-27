import "@/setupThreeGlobal";
import {technicianPilotSkirmish,technicianCases} from "@/test/helpers/AresTechnicianPilot";
(window as any).runTechnicianPilots=()=>Object.fromEntries(technicianCases.map(mode=>[mode,technicianPilotSkirmish(mode)]));
