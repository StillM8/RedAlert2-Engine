import {test,expect} from "bun:test";
import {mixedSurvivorHealing} from "../helpers/MixedSurvivorHealing";
for(const selected of [false,true])for(const explicit of [false,true])for(const healing of [false,true])test("surviving original rider follows global healing clock "+[selected,explicit,healing],()=>{
    const r=mixedSurvivorHealing(selected,explicit,healing),alive=selected||explicit;
    expect(r.initialHp).toBe(75);expect(r.held).toBe(true);expect(r.boarded).toBe(42);expect(r.death).toBe(46);expect(r.tick).toBe(545);
    expect(r.id).toBe(r.rider);expect(r.moved).toBe(alive);expect(r.alive).toBe(alive);expect(r.hp).toBe(alive?(healing?100:75):0);
    expect(r.score.infantryLosses).toBe(alive?0:2);expect(r.score.points).toBe(alive?10:16);
    expect(r.pulses.map(p=>[p.tick,p.hp])).toEqual(healing?(alive?[[0,82],[180,89],[360,96],[540,100]]:[[0,82]]):[]);
    expect(r.pulses.every(p=>p.id===r.rider&&p.spawned&&p.registered&&!p.held)).toBe(true);
},30000);
