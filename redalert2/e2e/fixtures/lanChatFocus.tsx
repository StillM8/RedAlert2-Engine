import React from 'react';
import { createRoot } from 'react-dom/client';
import { LanSetup } from '@/gui/screen/mainMenu/lan/component/LanSetup';
import { LanSetupScreen } from '@/gui/screen/mainMenu/lan/LanSetupScreen';
import type { LanMeshSession, LanMeshSnapshot } from '@/network/lan/LanMeshSession';
import { EventDispatcher } from '@/util/event';
import { LanRoomSession } from '@/network/lan/LanRoomSession';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { ChatHistory } from '@/gui/chat/ChatHistory';
import { SlotType } from '@/network/gameopt/SlotInfo';
import type { GameOpts } from '@/game/gameopts/GameOpts';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MapDigest } from '@/engine/MapDigest';
import { RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS, NO_TEAM_ID } from '@/game/gameopts/constants';

// Deterministic fixture link only; the project LanRoomSession and UI below
// are real. The browser qualification does not contact STUN or claim ICE.
const role = new URLSearchParams(location.search).get('role') ?? 'host';
const roles = { host: { id: 'authored-host', name: 'Authored Host' }, guest: { id: 'authored-guest', name: 'Authored Guest' } };
class FixtureMesh {
    readonly self = role === 'host' ? roles.host : roles.guest;
    readonly peer = role === 'host' ? roles.guest : roles.host;
    private inRoom = false;
    private connected = false;
    readonly onSnapshotChange = new EventDispatcher<FixtureMesh, LanMeshSnapshot>();
    readonly onLog = new EventDispatcher<FixtureMesh, any>();
    readonly onChat = new EventDispatcher<FixtureMesh, any>();
    readonly onAppMessage = new EventDispatcher<FixtureMesh, any>();
    getSelf() { return { ...this.self }; }
    getSnapshot(): LanMeshSnapshot {
        return { self: this.self, roomId: this.inRoom ? 'fixture-room' : undefined,
            isInRoom: this.inRoom, roomReady: this.connected, directPeerCount: this.connected ? 1 : 0,
            members: [{ ...this.self, isSelf: true, isDirect: false, status: 'self' },
                ...(this.connected ? [{ ...this.peer, isSelf: false, isDirect: true, status: 'connected' as const }] : [])],
            activeQrPayloadText: '' };
    }
    ensureLocalRoom() { this.inRoom = true; this.changed(); return this.getSnapshot(); }
    connect() { this.inRoom = this.connected = true; this.changed(); }
    changed() { this.onSnapshotChange.dispatch(this, this.getSnapshot()); }
    broadcastAppMessage(payload: unknown) { if (this.connected) this.deliver('app', payload); }
    sendAppMessage(peerId: string, payload: unknown) { if (peerId === this.peer.id) this.broadcastAppMessage(payload); }
    async sendChat(text: string) {
        this.onChat.dispatch(this, { from: this.self, text, timestamp: Date.now() });
        this.deliver('chat', text);
    }
    receive(kind: string, payload: any) {
        const event = { from: this.peer, ...(kind === 'chat' ? { text: payload } : { payload }), timestamp: Date.now() };
        (kind === 'chat' ? this.onChat : this.onAppMessage).dispatch(this, event);
    }
    private deliver(kind: string, payload: unknown) { void (window as any).deliverLanFixture(kind, payload); }
}
const fixtureMesh = new FixtureMesh();
const mesh = fixtureMesh as unknown as LanMeshSession;
const mp = { mustAlly: false, alliesAllowed: true, minMoney: 0, maxMoney: 20000, moneyIncrement: 1000, minUnitCount: 0, maxUnitCount: 10 };
const rules = { getMultiplayerCountries: () => [], getMultiplayerColors: () => new Map(), mpDialogSettings: mp };
const gameMode = { id: 0, label: 'Authored mode', mpDialogSettings: mp };
const gameModes = { getAll: () => [gameMode], getById: () => gameMode };
// Both isolated browser contexts have independently constructed copies of
// this small authored official-map substitute. The focus fixture does not
// launch its terrain, but LAN admission must verify actual matching bytes.
const focusMap = VirtualFile.fromBytes(new TextEncoder().encode(
    '[Basic]\nName=Authored focus fixture\nNewINIFormat=4\nMultiplayerOnly=yes\n[Map]\nSize=0,0,24,24\nLocalSize=2,3,19,18\nTheater=SNOW\n[Waypoints]\n0=19019\n1=26026\n'
), 'authored-focus.map');
const mapLoader = { load: async (name: string) => {
    if (name !== focusMap.filename) throw new Error('No such authored map in this fixture');
    return focusMap.freshReader();
} };
const mapList = { getAll: () => [], getByName: () => undefined };
const prefs = { getItem: () => undefined, setItem: () => {}, removeItem: () => {} };
const strings = { get: (key: string, ...args: any[]) => [key, ...args].join(' ') };
const room = new LanRoomSession(mesh, gameModes, mapLoader, 'authored-focus-fixture-v1');
const pregame = new PregameController(strings, rules, mapLoader, mapList, gameModes, prefs, mesh.getSelf().name);
const chatHistory = new ChatHistory();
const root = createRoot(document.getElementById('fixture')!);
const launches: string[] = [];
const sidebar = document.getElementById('sidebar')!;
// Exercise the production room/Ready/Start dispatch without loading native
// artwork or the rest of the game shell. Thin host renders its sidebar specs
// as ordinary buttons; the callbacks and room state are real project code.
const screen = Object.create(LanSetupScreen.prototype) as any;
Object.assign(screen, {
    meshSession: mesh,
    roomSession: room,
    messageBoxApi: { show: (text: string) => { throw new Error(text); } },
    controller: { setSidebarButtons: (buttons: any[]) => {
        sidebar.replaceChildren(...buttons.map(spec => {
            const button = document.createElement('button');
            button.textContent = spec.label;
            button.disabled = Boolean(spec.disabled);
            button.addEventListener('click', spec.onClick);
            return button;
        }));
    } },
});
const refreshSidebar = () => screen.refreshSidebarButtons();
mesh.onSnapshotChange.subscribe(refreshSidebar);
room.onSnapshotChange.subscribe(refreshSidebar);
room.onLaunch.subscribe(descriptor => launches.push(descriptor.gameId));
refreshSidebar();
root.render(<LanSetup strings={strings} meshSession={mesh} roomSession={room} chatHistory={chatHistory} pregameController={pregame} recentSessions={[]} onStartGame={async () => screen.startLanGame()} onLeaveRoom={async () => {}} onChangeMap={async () => {}} onToggleReady={async () => {}} onHostPregameChanged={() => room.applyHostPregameSnapshot(pregame.getSnapshot())}/>);
const gameOpts: GameOpts = {
    gameMode: 0, gameSpeed: 4, credits: 10000, unitCount: 0, shortGame: false,
    superWeapons: true, buildOffAlly: false, mcvRepacks: false, cratesAppear: false,
    hostTeams: false, destroyableBridges: true, multiEngineer: false, noDogEngiKills: false,
    mapName: focusMap.filename, mapTitle: 'Authored focus fixture', mapDigest: MapDigest.compute(focusMap), mapSizeBytes: focusMap.getSize(),
    maxSlots: 2, mapOfficial: true,
    humanPlayers: [{ name: mesh.getSelf().name, countryId: RANDOM_COUNTRY_ID, colorId: RANDOM_COLOR_ID, startPos: RANDOM_START_POS, teamId: NO_TEAM_ID }],
    aiPlayers: new Array(8).fill(undefined),
};
const slotsInfo = [{ type: SlotType.Player, name: mesh.getSelf().name }, { type: SlotType.Open }, ...new Array(6).fill(null).map(() => ({ type: SlotType.Closed }))];
(window as any).lanFocus = {
    startHosting: () => room.startHosting({ gameOpts, slotsInfo, currentMapFile: focusMap.freshReader() }),
    connect: () => fixtureMesh.connect(),
    receive: (kind: string, payload: unknown) => fixtureMesh.receive(kind, payload),
    snapshot: () => room.getSnapshot(),
    verifiedMap: () => {
        const file=room.getResolvedMapFile();
        return file ? {name:file.filename,digest:MapDigest.compute(file),size:file.getSize()} : undefined;
    },
    launches: () => launches.slice(),
};
