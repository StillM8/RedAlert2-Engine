import {test} from 'bun:test';
import {runOrdinaryRoutedNavalReadyHold as run} from '@/test/helpers/OrdinaryRoutedNavalReadyHold';
import {routedNavalCases,verifyRoutedNavalHold} from '@/test/helpers/OrdinaryRoutedNavalReadyHoldCases';
for(const opts of routedNavalCases)test('ordinary routed naval paid Ready hold '+JSON.stringify(opts),()=>{const r=run(opts);console.log(JSON.stringify({opts,r}));verifyRoutedNavalHold(r,opts);},20000);
