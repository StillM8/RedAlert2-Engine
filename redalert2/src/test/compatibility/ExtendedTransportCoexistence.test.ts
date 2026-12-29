import { expect, test } from "bun:test";
import { startExtendedTransportScenario } from "@/test/helpers/OpenTransportScenario";

for (const edition of ["none", "extended-169"] as const) {
    test(`passenger range and damage survive the ${edition} XP policy`, () => {
        const g = startExtendedTransportScenario(edition);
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
