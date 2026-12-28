import {test} from 'bun:test';
import {observeOrdinaryNavalBuildUpPlacement} from '../helpers/OrdinaryNavalBuildUpPlacementResearch';
import {navalBuildUpCases} from '../helpers/OrdinaryNavalBuildUpPlacementCases';
import {verifyNavalBuildUp} from '../helpers/OrdinaryNavalBuildUpPlacementAssertions';
for(const [name,opts] of Object.entries(navalBuildUpCases))test('ordinary naval BuildUp placement: '+name,()=>{
    verifyNavalBuildUp(observeOrdinaryNavalBuildUpPlacement(opts),opts);
},30000);
