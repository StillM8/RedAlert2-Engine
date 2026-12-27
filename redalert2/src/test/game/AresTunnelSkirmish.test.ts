import { describe,test } from "bun:test";
import { tunnelSkirmish,tunnelCases } from "../helpers/AresTunnelSkirmish";
import { assertTunnelSkirmish } from "../helpers/AresTunnelAssertions";
describe("Ares declared tunnel house queues",()=>{
    for(const mode of tunnelCases)test(mode,()=>assertTunnelSkirmish(mode,tunnelSkirmish(mode)),30000);
});
