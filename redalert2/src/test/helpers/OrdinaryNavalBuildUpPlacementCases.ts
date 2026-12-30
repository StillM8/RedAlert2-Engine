import type {NavalBuildUpResearchOptions} from './OrdinaryNavalBuildUpPlacementResearch';
export const navalBuildUpCases:Record<string,NavalBuildUpResearchOptions>={};
for(const edition of ['none','extended-169'] as const){
    navalBuildUpCases[`hold-${edition}`]={edition,limit:-7,mode:'hold'};
    navalBuildUpCases[`legal-open-${edition}`]={edition,limit:7,mode:'legal-open'};
}
navalBuildUpCases['hold-human-stock']={edition:'none',human:true,limit:7,mode:'hold'};
navalBuildUpCases['hold-phobos']={edition:'none',phobos:true,limit:-7,mode:'hold'};
navalBuildUpCases['hold-mixed']={edition:'extended-169',phobos:true,limit:-7,mode:'hold'};
navalBuildUpCases['hold-npatch-disabled-limit']={edition:'extended-169',limit:-7,limitSwitch:false,mode:'hold'};
navalBuildUpCases['legal-open-human-stock']={edition:'none',human:true,limit:-7,mode:'legal-open'};
navalBuildUpCases['legal-open-mixed']={edition:'extended-169',phobos:true,limit:7,mode:'legal-open'};
navalBuildUpCases['cancel-buildup-stock']={edition:'none',limit:-7,mode:'cancel-buildup'};
navalBuildUpCases['cancel-ready-npatch']={edition:'extended-169',human:true,limit:-7,mode:'cancel-ready'};
navalBuildUpCases['loss-ready-npatch']={edition:'extended-169',limit:-7,mode:'loss-ready'};
navalBuildUpCases['loss-buildup-stock']={edition:'none',limit:7,mode:'loss-buildup'};
navalBuildUpCases['alternate-mixed']={edition:'extended-169',phobos:true,limit:-7,mode:'alternate'};
navalBuildUpCases['keep-primary-stock']={edition:'none',limit:-7,mode:'keep-primary'};
navalBuildUpCases['explicit-control-mixed']={edition:'extended-169',phobos:true,limit:-7,mode:'explicit-control'};

navalBuildUpCases['underwater-hold-human-stock']={edition:'none',human:true,limit:7,mode:'hold',underwater:true};
navalBuildUpCases['underwater-legal-open-human-stock']={edition:'none',human:true,limit:7,mode:'legal-open',underwater:true};

for(const underwater of [false,true])for(const mode of ['hold','legal-open','explicit-control'] as const){
    navalBuildUpCases[`ship-locomotor-${underwater?'underwater':'surface'}-${mode}`]={
        edition:'none',human:true,limit:7,mode,underwater,shipLocomotor:true};
}
