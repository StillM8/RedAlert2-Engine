import {outcomeIdentityMap} from "./CampaignOutcomeIdentity";
/** Country type 1 is Support's only type. Legacy numeric references can
 * misidentify Guard via non-country aliases; Guard is the decoy ally. */
export function rawStockCountryOutcomeMap(source:string,hold=false){
    return outcomeIdentityMap(source,"Support",hold)
        .replace("[Guard]\nCountry=Ochre\nColor=Red","[Guard]\nCountry=Indigo\nColor=Red\nAllies=Lead")
        .replace("\nAllies=Support","\nAllies=Guard")
        .replace("[Support]\nCountry=Ochre\nColor=Blue\nAllies=Lead","[Support]\nCountry=Ochre\nColor=Blue")
        .replace(/^(VICTORY=1,[12],0,)Support,/m,(_,prefix)=>prefix+"1,");
}
