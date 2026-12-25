import { expect, test } from "bun:test";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";

// The two extensions use the same temporary passenger weapon, but answer
// different questions: how it fires and who receives experience for its kill.
const overlay = `[General]
VeteranRatio=100
[VAN]
Cost=100
Trainable=yes
TrainPassengers=yes
OpenTopped.RangeBonus=3
OpenTopped.DamageMultiplier=2.5
[RIDER]
Trainable=yes
[RiderSecondary]
ROF=25
[DEPOT]
Strength=200
Cost=11
`;

for (const edition of ["none", "extended-169"] as const) {
    test(`passenger range and damage survive the ${edition} XP policy`, () => {
        const g = startOpenTransportScenario("secondary-bonus", {
            overlay, npatchEdition: edition,
        });
        try {
            g.board();
            const loaded = g.step(100);
            expect(loaded.passengers).toBe(1);
            expect(loaded.weapon).toBe("RiderSecondary");
            expect(loaded.range).toBe(8);
            expect(loaded.hitPoints).toBe(200);
            g.attack();
            for (let i = 0; i < 110 && g.read().hitPoints === 200; i++) g.step();
            expect(g.read().hitPoints).toBe(100);
            for (let i = 0; i < 110 && g.read().hitPoints > 0; i++) g.step();
            expect(g.read().hitPoints).toBe(0);
            expect(g.readExperience()).toEqual(edition === "none"
                ? { rider: 0, van: 11 } : { rider: 11, van: 0 });
        } finally {
            g.dispose();
        }
    }, 20000);
}
