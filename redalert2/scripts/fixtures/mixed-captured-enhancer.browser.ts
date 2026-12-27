import {runSabotageOwnership} from "../../src/test/helpers/NpatchSabotageOwnership";
Object.assign(window,{mixedCapture:(n:boolean,p:boolean)=>runSabotageOwnership({kind:"capture",edition:n?"extended-169":"none",mixedEnhancer:p?"0.4.0.2":"none"})});
