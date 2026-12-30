// Independently authored synthetic STARTV3/launch/map fixture. No actual
// player identities, binaries, original maps, profiles or service addresses.
import type { StaticV3LocalAdmission } from "../../network/cncnet/CnCNetV3StaticBridge";

export const staticV3FixtureChannel = "#openrts-lab-fixture";
export const staticV3FixtureSeats = [
    { name: "Indigo", v3Id: 2102014769, gameId: 48000, side: 1, color: 1 },
    { name: "Gold", v3Id: 352975194, gameId: 47999, side: 3, color: 4 },
    { name: "Violet", v3Id: 2632494981, gameId: 47998, side: 2, color: 6 },
] as const;

// Independently computed SHA1(UTF8 exact name:channel) first 4 LE bytes.
// These expected vectors never call the production codec or ID function.
export const indigoV3 = [0x31, 0x33, 0x4a, 0x7d] as const;
export const goldV3 = [0x5a, 0xf9, 0x09, 0x15] as const;
export const indigoGame = [0xbb, 0x80] as const;
export const goldGame = [0xbb, 0x7f] as const;
export const indigoRegistration = Uint8Array.of(...indigoV3, 0, 0, 0, 0);
export const goldRegistration = Uint8Array.of(...goldV3, 0, 0, 0, 0);
export const forwardInner = Uint8Array.of(...indigoGame, ...goldGame, 0x00, 0xff, 0x07);
export const reverseInner = Uint8Array.of(...goldGame, ...indigoGame, 0xfe, 0x2a);
export const forwardOuter = Uint8Array.of(...indigoV3, ...goldV3, ...forwardInner);
export const reverseOuter = Uint8Array.of(...goldV3, ...indigoV3, ...reverseInner);

export function staticV3Fixture(port = 52000, count = 2): StaticV3LocalAdmission {
    const seats = staticV3FixtureSeats.slice(0, count);
    const fields = (p: typeof seats[number]) =>
        `Name=${p.name}\nSide=${p.side}\nColor=${p.color}\nIsSpectator=False\nPort=${p.gameId}\n`;
    const views = seats.map((local, i) => ({
        launchText: "[Settings]\n" + fields(local) +
            `PlayerCount=${seats.length}\nScenario=spawnmap.ini\nUIMapName=Authored Static Test\nUIGameMode=Battle\n` +
            "AIPlayers=0\nSeed=104\nGameID=9701\nProtocol=2\nFrameSendRate=3\nMaxAhead=40\n" +
            "MapSHA1=599c1e4403916bd8d91f68798272c13aa8da1255\nBroadcastedGameOptionValues=1;0;0\n" +
            "GameClientVersion=authored-fixture\nHost=" + (i === 0 ? "True" : "False") +
            // Each native player's game-facing bridge listener is separate
            // from the remote static tunnel; intentionally different here.
            "\n[Tunnel]\nIp=127.0.0.1\nPort=" + (51010 + i) + "\n" +
            seats.filter(p => p !== local).reverse().map((p, j) => "[Other" + (j + 1) + "]\n" +
                fields(p) + "Ip=0.0.0.0\n").join(""),
        originalMap: new File(["[Map]\nSize=0,0,16,16\n"], "authored.map"),
        generatedMap: new Blob(["[Map]\nSize=0,0,16,16\n[Basic]\nMultiplayerOnly=Yes\n"]),
    }));
    return {
        mode: "static-v3",
        xnaReference: "aaace622f55b63e31ab41af42ff16a265d513d84",
        spawnerReference: "d442aed24d688a38208b3ef3899c64cf0117f835",
        channelName: staticV3FixtureChannel,
        startPayload: "9701;" + seats.map(p => p.v3Id + ";" + p.name + ";127.0.0.1:" + port).join(";"),
        tunnelPort: port,
        launchViews: views,
    };
}
