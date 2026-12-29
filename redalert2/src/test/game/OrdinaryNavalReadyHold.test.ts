import {test} from 'bun:test';
import {runOrdinaryNavalReadyHold as run} from '@/test/helpers/OrdinaryNavalReadyHold';
import {navalHoldCases,verifyNavalHold} from '@/test/helpers/OrdinaryNavalReadyHoldCases';
for(const opts of navalHoldCases)test('ordinary naval paid Ready placement '+JSON.stringify(opts),()=>{const r=run(opts);console.log(JSON.stringify({opts,r}));verifyNavalHold(r,opts);},20000);
