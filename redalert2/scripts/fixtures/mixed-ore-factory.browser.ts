import {harvesterReservationSkirmish} from "../../src/test/helpers/AresHarvesterReservation";
Object.assign(window,{mixedOreFactory:(phobos:boolean,allow:boolean)=>harvesterReservationSkirmish("chrono-default",true,{phobos,allow})});
