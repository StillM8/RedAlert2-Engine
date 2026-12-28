import {observeOrdinaryNavalBuildUpPlacement} from '../src/test/helpers/OrdinaryNavalBuildUpPlacementResearch';
import {navalBuildUpCases as cases} from '../src/test/helpers/OrdinaryNavalBuildUpPlacementCases';
const selected=process.argv.slice(2);
for(const [name,opts] of Object.entries(cases)){
    if(selected.length&&!selected.includes(name))continue;
    const r=observeOrdinaryNavalBuildUpPlacement(opts);
    console.log(JSON.stringify({name,opts,r}));
}
