import "@/setupThreeGlobal";
import {harvesterReservationSkirmish,reservationCases} from "@/test/helpers/AresHarvesterReservation";
(window as any).runHarvesterReservations=()=>({
    single:reservationCases.map(mode=>harvesterReservationSkirmish(mode)),
    two:(["chrono-default","chrono-high","chrono-low"] as const).map(mode=>harvesterReservationSkirmish(mode,true)),
});
