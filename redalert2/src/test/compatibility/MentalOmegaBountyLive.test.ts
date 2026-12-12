import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createMentalOmegaVfs } from "../../../../scripts/mental-omega-content";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { getGameProfile } from "@/engine/GameProfile";
import { Rules } from "@/game/rules/Rules";
import { parseAresBountyGeneralRules } from "@/extensions/ares/AresBounty";

/**
 * The Ares bounty against the real Mental Omega rules.
 *
 * MO authors Bounty on 341 TechnoTypes and a global BountyEnablers list.
 * This checks that the engine's parser consumes that data as written, rather
 * than only against synthetic fixtures.
 */
const MO_INSTALL = process.env.MO_INSTALL_DIR ?? "/mnt/misc/Games/Red Alerts/RA2 MO";
const MO_AVAILABLE = existsSync(join(MO_INSTALL, "ra2md.mix"));

describe.skipIf(!MO_AVAILABLE)("Mental Omega bounty data", () => {
    test("reads MO's global bounty enablers", () => {
        const { vfs } = createMentalOmegaVfs(MO_INSTALL);
        const loader = new IniSourceLoader(vfs);
        const rulesIni = loader.loadEffectiveIni("rulesmo.ini");
        expect(rulesIni).toBeDefined();

        const general = parseAresBountyGeneralRules(rulesIni!.ini.getSection("General")!);
        // MO enables bounties through the FAREPR house. The parser keeps the
        // authored spelling.
        expect(general.enablers.map((name) => name.toLocaleLowerCase("en-US"))).toContain("farepr");
    }, 120_000);

    test("resolves MO's authored bounty values on real TechnoTypes", () => {
        const { vfs } = createMentalOmegaVfs(MO_INSTALL);
        const loader = new IniSourceLoader(vfs);
        const rulesIni = loader.loadEffectiveIni("rulesmo.ini");
        const rules = new Rules(rulesIni!.ini.clone());

        // MO authors a bounty on a large part of its unit roster.
        const infantry = [...rules.infantryRules.values()];
        const withBounty = infantry.filter((entry: any) => entry.aresBounty?.enabled);
        expect(withBounty.length).toBeGreaterThan(50);

        // The values are the authored ones, not defaults.
        const conscript = rules.infantryRules.get("E1") as any;
        expect(conscript).toBeDefined();
        expect(conscript.aresBounty?.enabled).toBe(true);
        expect(conscript.aresBounty?.value).toBe(25);
    }, 120_000);

    test("MO's profile carries the Ares runtime, and vanilla does not", () => {
        expect(getGameProfile("mental-omega").extensionRuntime).toBe("ares");
        expect(getGameProfile("ra2").extensionRuntime).toBeUndefined();
        expect(getGameProfile("yr").extensionRuntime).toBeUndefined();
    });
});
