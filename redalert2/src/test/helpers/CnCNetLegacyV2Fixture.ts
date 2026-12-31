// Authored synthetic local allocation/STARTV2/launch/map fixture. No actual
// players, game assets, packet captures, binaries or service endpoints.
import type { LegacyV2Allocation, LegacyV2LocalAdmission } from "../../network/cncnet/CnCNetV2LegacyBridge";

export const legacyV2FixtureSlots = [-1, 0] as const;
const names = ["Indigo", "Gold", "Violet", "Coral", "Slate", "Jade", "Pearl", "Amber"];
// Independent literal big-endian signed slot headers: -1 is FFFF,
// zero is 0000. Neither is treated as a V3 registration/broadcast.
export const v2Forward = Uint8Array.of(0xff, 0xff, 0x00, 0x00, 0x00, 0xff, 0x07);
export const v2Reverse = Uint8Array.of(0x00, 0x00, 0xff, 0xff, 0xfe, 0x2a);

export function legacyV2Fixture(tunnelPort = 52000, slots: readonly number[] = legacyV2FixtureSlots,
    allocation: LegacyV2Allocation = { tunnelPort, slots }): LegacyV2LocalAdmission {
    const seats = slots.map((slot, i) => ({ name: names[i], slot, side: i % 2, color: i + 1 }));
    const fields = (p: typeof seats[number]) =>
        `Name=${p.name}\nSide=${p.side}\nColor=${p.color}\nIsSpectator=False\nPort=${p.slot}\n`;
    const launchViews = seats.map((local, i) => ({
        launchText: "[Settings]\n" + fields(local) +
            `PlayerCount=${seats.length}\nScenario=spawnmap.ini\nUIMapName=Authored V2 Test\nUIGameMode=Battle\n` +
            "AIPlayers=0\nSeed=104\nGameID=9701\nProtocol=2\nFrameSendRate=3\nMaxAhead=40\n" +
            "MapSHA1=599c1e4403916bd8d91f68798272c13aa8da1255\nBroadcastedGameOptionValues=1,0,0\n" +
            "GamePackageVersion=authored-fixture\nRa2Mode=False\nHost=" + (i === 0 ? "True" : "False") +
            // All V2 launch perspectives share the actual tunnel UDP port,
            // not a private per-player V3 local game bridge listener.
            "\n[Tunnel]\nIp=127.0.0.1\nPort=" + tunnelPort + "\n" +
            seats.filter(p => p !== local).reverse().map((p, j) => "[Other" + (j + 1) + "]\n" +
                fields(p) + "Ip=0.0.0.0\n").join(""),
        originalMap: new File(["[Map]\nSize=0,0,16,16\n"], "authored.map"),
        generatedMap: new Blob(["[Map]\nSize=0,0,16,16\n[Basic]\nMultiplayerOnly=Yes\n"]),
    }));
    return {
        mode: "legacy-v2",
        xnaReference: "aaace622f55b63e31ab41af42ff16a265d513d84",
        spawnerReference: "d442aed24d688a38208b3ef3899c64cf0117f835",
        serverReference: "3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0",
        packageReference: "62c2efdb6e72e2c8932f6cb049094691bfeeea9c",
        allocation,
        startPayload: "9701;" + seats.map(p => p.name + ";127.0.0.1:" + p.slot).join(";"),
        launchViews,
    };
}
