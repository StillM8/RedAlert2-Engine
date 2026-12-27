import "@/setupThreeGlobal";
import {runCountryPower,countryPowerCases,countryPowerPlanCases} from "@/test/helpers/AresCountryAiPowerPlants";
(window as any).runCountryPower=()=>({
    ordinary:countryPowerCases.map(([name,probe,want])=>({name,want,result:runCountryPower(probe)})),
    plans:countryPowerPlanCases.map(([name,probe,stockCount])=>({name,stockCount,result:runCountryPower(probe)})),
    multi:[runCountryPower({list:"MODGEN,NAPOWR"}),runCountryPower({list:"NAPOWR,MODGEN"})],
});
