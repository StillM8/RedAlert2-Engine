import { expect, test } from "bun:test";
import { ReplaySelScreen } from "@/gui/screen/replay/ReplaySelScreen";
import { ReplayManager } from "@/gui/ReplayManager";
import { ReplayKeepRecoveryError, ReplayStorageError } from "@/gui/replay/ReplayStorageError";
import { ReplayStorageMemStorage } from "@/gui/replay/ReplayStorageMemStorage";
import { Replay } from "@/network/gamestate/Replay";

function deferred<T>() {
    let resolve!: (v: T) => void, reject!: (error: unknown) => void;
    const promise = new Promise<T>((r, j) => { resolve = r; reject = j; });
    return { promise, resolve, reject };
}

class DelayedStorage extends ReplayStorageMemStorage {
    deleteGate = deferred<void>();
    entered = deferred<void>();
    deleted: string[] = [];
    override async deleteReplayData(meta: Parameters<ReplayStorageMemStorage["deleteReplayData"]>[0]) {
        this.entered.resolve();
        await this.deleteGate.promise;
        await super.deleteReplayData(meta);
        this.deleted.push(meta.id);
    }
}

function authoredReplay(name: string) {
    const r = new Replay();
    r.name = name; r.gameId = name; r.gameTimestamp = 42; r.engineVersion = "fixture"; r.modHash = "fixture";
    r.gameOpts = { mapName: "fixture.map", humanPlayers: [{ name: "Fixture" }] };
    r.finish(1);
    return r;
}

async function fixture(autoEnter = true) {
    const storage = new DelayedStorage(), manager = new ReplayManager(storage);
    const b = await manager.saveReplay(authoredReplay("B"), true), a = await manager.saveReplay(authoredReplay("A"), true);
    const confirmations: string[] = [], errors: string[] = [], routes: unknown[] = [], buttonsHistory: any[][] = [];
    const prompts: ReturnType<typeof deferred<boolean>>[] = [];
    let buttons: any[] = [], form: any = {};
    let select: (row: any, doubleClick?: boolean) => void = () => {}, ref: (r: any) => void = () => {};
    let inputInstalls = 0, loadCalls = 0, detailCalls = 0;
    let submitKeep: ((name: string) => void | Promise<void>) | undefined;
    const originalLoad = manager.loadSerializedReplay.bind(manager);
    manager.loadSerializedReplay = async meta => { loadCalls++; return originalLoad(meta); };
    const screen = new ReplaySelScreen("fixture", "fixture", undefined, undefined,
        { goToScreen: (_type, params) => routes.push(params) },
        { get: (key, ...args) => [key, ...args].join("|") },
        { render: (node: any) => {
            const currentForm = form = { ...node.props.props };
            select = currentForm.onSelectReplay;
            ref = node.props.innerRef;
            ref({ applyOptions: (fn: (f: any) => void) => fn(currentForm) });
            return [{}];
        } },
        { handle: (_e, msg) => errors.push(msg) },
        {
            show() {},
            confirm: msg => { confirmations.push(msg); const prompt = deferred<boolean>(); prompts.push(prompt); return prompt.promise; },
            destroy() {},
        },
        manager as any);
    // The actual screen/list callbacks and ReplayManager storage mutation are
    // under test. The browser-only file picker and unrelated parsed details
    // presentation are deterministic seams; no replay admission is bypassed.
    (screen as any).initFileInput = () => { inputInstalls++; };
    (screen as any).showKeepReplayBox = (_default: string, submit: typeof submitKeep) => { submitKeep = submit; };
    (screen as any).loadReplayDetails = (entry: any) => {
        detailCalls++;
        (screen as any).form?.applyOptions((options: any) => { options.selectedReplayDetails = { id: entry.id }; });
    };
    screen.setController({
        toggleMainVideo() {}, setMainComponent() {}, setSidebarButtons(v: any[]) { buttons = v; buttonsHistory.push(v); },
        showSidebarButtons() {}, hideSidebarButtons: async () => {}, popScreen() { routes.push("pop"); },
    });
    if (autoEnter) await screen.onEnter();
    return { storage, manager, screen, a, b, confirmations, prompts, errors, routes, buttonsHistory,
        form: () => form, buttons: () => buttons, select: (id: string) => select(form.replays.find((row: any) => row.id === id)),
        delete: () => buttons.find(v => v.label === "GUI:DeleteReplay").onClick(),
        keep: (name: string) => {
            buttons.find(v => v.label === "GUI:RenameReplay").onClick();
            expect(submitKeep).toBeDefined();
            return submitKeep!(name);
        },
        callbacks: () => ({ select, ref }), loadCalls: () => loadCalls, detailCalls: () => detailCalls,
        inputInstalls: () => inputInstalls,
        installOtherRoute() { buttons = [{ label: "Home sentinel" }]; buttonsHistory.push(buttons); },
    };
}

test("confirmed replay deletion removes exactly A once and leaves newer selected B and its details intact", async () => {
    const f = await fixture();
    expect(f.form().selectedReplay.id).toBe(f.a);
    const operation = f.delete();
    await f.delete();
    expect(f.confirmations).toEqual(["GUI:ConfirmDeleteReplay|A"]);
    f.prompts[0].resolve(true);
    await f.storage.entered.promise;
    f.select(f.b);
    expect(f.form().selectedReplayDetails).toEqual({ id: f.b });
    f.storage.deleteGate.resolve();
    await operation;
    expect(f.storage.deleted).toEqual([f.a]);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([f.b]);
    expect(f.form().replays.map((row: any) => row.id)).toEqual([f.b]);
    expect(f.form().selectedReplay.id).toBe(f.b);
    expect(f.form().selectedReplayDetails).toEqual({ id: f.b });
    expect(f.buttons().find(v => v.label === "GUI:LoadReplay").disabled).toBe(false);
    expect(f.errors).toEqual([]);
});

test("old replay delete button and cancelled confirmation cannot delete a different selected row", async () => {
    const f = await fixture(), old = f.buttons().find(v => v.label === "GUI:DeleteReplay").onClick;
    f.select(f.b);
    await old();
    expect(f.confirmations).toEqual([]);
    const operation = f.delete();
    expect(f.confirmations).toEqual(["GUI:ConfirmDeleteReplay|B"]);
    f.prompts[0].resolve(false);
    await operation;
    expect(f.storage.deleted).toEqual([]);
    expect(f.form().selectedReplay.id).toBe(f.b);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([f.a, f.b]);
});

test("leaving before replay confirmation prevents stale deletion; the new view can delete its own selection", async () => {
    const f = await fixture(), operation = f.delete();
    await f.screen.onLeave();
    f.installOtherRoute();
    const count = f.buttonsHistory.length;
    f.prompts[0].resolve(true);
    await operation;
    expect(f.storage.deleted).toEqual([]);
    expect(f.buttonsHistory).toHaveLength(count);
    await f.screen.onEnter();
    expect(f.form().selectedReplay.id).toBe(f.a);
    const next = f.delete();
    f.prompts[1].resolve(true);
    await f.storage.entered.promise;
    f.storage.deleteGate.resolve();
    await next;
    expect(f.storage.deleted).toEqual([f.a]);
    expect(f.form().selectedReplay).toBeUndefined();
    expect(f.form().selectedReplayDetails).toBeUndefined();
});

test("admitted replay deletion may finish after leaving without rewriting Home or reporting an old error", async () => {
    const f = await fixture(), operation = f.delete();
    f.prompts[0].resolve(true);
    await f.storage.entered.promise;
    await f.screen.onLeave();
    f.installOtherRoute();
    const count = f.buttonsHistory.length;
    f.storage.deleteGate.resolve();
    await operation;
    expect(f.storage.deleted).toEqual([f.a]);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([f.b]);
    expect(f.buttons()).toEqual([{ label: "Home sentinel" }]);
    expect(f.buttonsHistory).toHaveLength(count);
    expect(f.errors).toEqual([]);
});

test("an admitted replay delete finishing after re-entry never rewrites the new form or clears B", async () => {
    const f = await fixture(), operation = f.delete();
    f.prompts[0].resolve(true);
    await f.storage.entered.promise;
    await f.screen.onLeave();
    // The real manager queues force-refresh behind the admitted deletion.
    // The new view owns its own list publication rather than the old callback.
    const reentry = f.screen.onEnter();
    const current = f.form(), count = f.buttonsHistory.length;
    expect(current.replays).toBeUndefined();
    f.storage.deleteGate.resolve();
    await operation;
    await reentry;
    expect(f.storage.deleted).toEqual([f.a]);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([f.b]);
    expect(f.form()).toBe(current);
    expect(current.replays.map((row: any) => row.id)).toEqual([f.b]);
    expect(current.selectedReplay.id).toBe(f.b);
    expect(current.selectedReplayDetails).toEqual({ id: f.b });
    expect(f.buttonsHistory).toHaveLength(count + 1);
});

test("a same-ID list refresh while confirmation is pending invalidates the old rendered replay row", async () => {
    const f = await fixture(), old = f.form().selectedReplay, operation = f.delete();
    // Exercise the real existing import/rename row-publication boundary
    // without pretending to import another file in a deletion-only test.
    const screen = f.screen as any;
    screen.refreshReplayRows(screen.view, await f.manager.loadList());
    expect(f.form().selectedReplay.id).toBe(old.id);
    expect(f.form().selectedReplay).not.toBe(old);
    f.prompts[0].resolve(true);
    await operation;
    expect(f.storage.deleted).toEqual([]);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([f.a, f.b]);
});

test("a pre-delete delayed refresh cannot resurrect A or lose a newly recorded C or selected B", async () => {
    const f = await fixture();
    // This actual new recording exists before a pending import/keep-style
    // list refresh publishes it to the form. The old form still has A/B.
    const c = await f.manager.saveReplay(authoredReplay("C"), true);
    const stale = await f.manager.loadList(), delayed = deferred<typeof stale>();
    expect(stale.map(row => row.id)).toEqual([c, f.a, f.b]);
    expect(f.form().replays.map((row: any) => row.id)).toEqual([f.a, f.b]);
    const original = f.manager.loadList.bind(f.manager);
    let first = true;
    f.manager.loadList = (forceRefresh = false) => {
        if (first) { first = false; return delayed.promise; }
        return original(forceRefresh);
    };
    const screen = f.screen as any;
    const reload = screen.reloadReplayRows(screen.view);
    const operation = f.delete();
    f.prompts[0].resolve(true);
    await f.storage.entered.promise;
    f.select(f.b);
    const selected = f.form().selectedReplay, details = f.form().selectedReplayDetails;
    const detailCalls = f.detailCalls();
    f.storage.deleteGate.resolve();
    await operation;
    expect(f.form().replays.map((row: any) => row.id)).toEqual([c, f.b]);
    expect(f.form().selectedReplay).toBe(selected);
    expect(f.form().selectedReplayDetails).toBe(details);
    expect(f.detailCalls()).toBe(detailCalls);
    const n = f.buttonsHistory.length;
    delayed.resolve(stale);
    await reload;
    expect(f.buttonsHistory).toHaveLength(n);
    expect(f.form().replays.map((row: any) => row.id)).toEqual([c, f.b]);
    expect(f.form().selectedReplay).toBe(selected);
    expect(f.form().selectedReplayDetails).toBe(details);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([c, f.b]);
    expect(f.storage.deleted).toEqual([f.a]);
});

test("a post-delete list read failure is not a deletion failure and keeps the removed row out", async () => {
    const f = await fixture(), operation = f.delete();
    f.prompts[0].resolve(true);
    await f.storage.entered.promise;
    f.select(f.b);
    const selected = f.form().selectedReplay, details = f.form().selectedReplayDetails;
    const original = f.manager.loadList.bind(f.manager);
    // The manager has already checked the current manifest before it entered
    // deletion storage. Fail only the subsequent view refresh read.
    f.manager.loadList = async () => { throw Error("authored post-delete list failure"); };
    f.storage.deleteGate.resolve();
    await operation;
    f.manager.loadList = original;
    expect(f.storage.deleted).toEqual([f.a]);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([f.b]);
    expect(f.form().replays.map((row: any) => row.id)).toEqual([f.b]);
    expect(f.form().selectedReplay).toBe(selected);
    expect(f.form().selectedReplayDetails).toBe(details);
    expect(f.errors).toEqual(["GUI:ReplayListError"]);
});

test("destroy cancels pending replay confirmation; a stale admitted storage failure is silent", async () => {
    const before = await fixture(), pending = before.delete();
    before.screen.destroy();
    before.installOtherRoute();
    const count = before.buttonsHistory.length;
    before.prompts[0].resolve(true);
    await pending;
    expect(before.storage.deleted).toEqual([]);
    expect(before.buttonsHistory).toHaveLength(count);
    const after = await fixture(), admitted = after.delete();
    after.prompts[0].resolve(true);
    await after.storage.entered.promise;
    after.screen.destroy();
    after.installOtherRoute();
    const afterCount = after.buttonsHistory.length;
    after.storage.deleteGate.reject(Error("authored stale deletion failure"));
    await admitted;
    expect(after.storage.deleted).toEqual([]);
    expect(after.errors).toEqual([]);
    expect(after.buttonsHistory).toHaveLength(afterCount);
});

test("current replay deletion failure preserves selected replay and existing localized error", async () => {
    const f = await fixture(), operation = f.delete();
    f.prompts[0].resolve(true);
    await f.storage.entered.promise;
    f.storage.deleteGate.reject(Error("authored storage rejection"));
    await operation;
    expect(f.storage.deleted).toEqual([]);
    expect(f.form().selectedReplay.id).toBe(f.a);
    expect(f.form().selectedReplayDetails).toEqual({ id: f.a });
    expect(f.errors).toEqual(["GUI:DeleteReplayError"]);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([f.a, f.b]);
    expect(f.buttons().find(v => v.label === "GUI:LoadReplay").disabled).toBe(false);
});

test("old replay rendered rows, refs and Load buttons cannot act on the new view even with the same ID", async () => {
    const f = await fixture(), old = f.callbacks(), oldB = f.form().replays.find((r: any) => r.id === f.b);
    const oldLoad = f.buttons().find(v => v.label === "GUI:LoadReplay").onClick;
    let staleWrites = 0;
    const staleRef = { applyOptions: () => { staleWrites++; } };
    await f.screen.onLeave();
    f.installOtherRoute();
    const count = f.buttonsHistory.length;
    old.ref(staleRef); old.select(oldB, true); await oldLoad();
    expect(f.buttonsHistory).toHaveLength(count);
    await f.screen.onEnter();
    const current = f.callbacks(), newB = f.form().replays.find((r: any) => r.id === f.b);
    expect(newB).not.toBe(oldB);
    const newCount = f.buttonsHistory.length;
    old.ref(staleRef); old.select(oldB, true); old.select(newB, true); current.select(oldB, true); await oldLoad();
    expect(f.buttonsHistory).toHaveLength(newCount);
    expect(f.loadCalls()).toBe(0);
    expect(f.routes).toEqual([]);
    expect(staleWrites).toBe(0);
    current.select(newB);
    expect(f.form().selectedReplay.id).toBe(f.b);
    expect(f.errors).toEqual([]);
});

for (const rejectOld of [false, true]) {
    test("a departed replay list " + (rejectOld ? "rejection" : "completion") + " cannot install UI or an error", async () => {
        const f = await fixture(false);
        const actual = await f.manager.loadList();
        const old = deferred<typeof actual>();
        const loadList = f.manager.loadList.bind(f.manager);
        f.manager.loadList = () => old.promise;
        const pending = f.screen.onEnter();
        f.screen.destroy();
        f.installOtherRoute();
        const n = f.buttonsHistory.length;
        if (rejectOld) old.reject(Error("authored late replay list error"));
        else old.resolve(actual);
        await pending;
        expect(f.buttonsHistory).toHaveLength(n);
        expect(f.inputInstalls()).toBe(0);
        expect(f.detailCalls()).toBe(0);
        expect(f.errors).toEqual([]);
        f.manager.loadList = loadList;
        await f.screen.onEnter();
        expect(f.inputInstalls()).toBe(1);
        expect(f.form().selectedReplay.id).toBe(f.a);
    });
}

test("committed Keep or Rename cleanup uncertainty force-refreshes the live list and reports the saved outcome", async () => {
    const f = await fixture();
    const gate = deferred<void>(), entered = deferred<void>();
    const originalLoad = f.manager.loadList.bind(f.manager);
    const forceReads: boolean[] = [];
    f.manager.loadList = (force = false) => { forceReads.push(force); return originalLoad(force); };
    f.manager.keepReplay = async (id, name) => {
        entered.resolve();
        await gate.promise;
        const rows = await f.storage.getManifest();
        await f.storage.saveManifest(rows.map(row => row.id === id ? { ...row, name } : row));
        throw new ReplayKeepRecoveryError("saved-cleanup-uncertain", Error("private filesystem error"));
    };
    const operation = f.keep("Renamed");
    await entered.promise;
    f.select(f.b);
    const selected = f.form().selectedReplay, details = f.form().selectedReplayDetails;
    gate.resolve();
    await operation;
    expect(forceReads).toEqual([true]);
    expect(f.form().replays.find((r: any) => r.id === f.a).name).toBe("Renamed");
    expect(f.form().selectedReplay).toBe(selected);
    expect(f.form().selectedReplayDetails).toBe(details);
    expect(f.errors).toEqual(["The replay was saved under its new name, but removal of the old copy could not be confirmed. Check the replay list."]);
});

test("uncertain Keep or Rename rollback reports preservation without automatically refreshing", async () => {
    const f = await fixture();
    const recovery = new ReplayKeepRecoveryError("rollback-uncertain", Error("private storage path"));
    f.manager.keepReplay = async () => { throw recovery; };
    const reads: boolean[] = [];
    f.manager.loadList = async (force = false) => { reads.push(force); throw Error("private index failure"); };
    await f.keep("Renamed");
    expect(reads).toEqual([]);
    expect(f.form().selectedReplay.name).toBe("A");
    expect(f.errors).toEqual([recovery.message]);
});

test("a departed Keep or Rename recovery cannot refresh another view or show its old error", async () => {
    const f = await fixture(), delayed = deferred<Awaited<ReturnType<ReplayManager["loadList"]>>>(), entered = deferred<void>();
    const recovery = new ReplayKeepRecoveryError("saved-cleanup-uncertain", Error("private storage error"));
    f.manager.keepReplay = async () => { throw recovery; };
    const load = f.manager.loadList.bind(f.manager);
    f.manager.loadList = force => {
        expect(force).toBe(true);
        entered.resolve();
        return delayed.promise;
    };
    const operation = f.keep("Renamed");
    await entered.promise;
    await f.screen.onLeave();
    f.installOtherRoute();
    const count = f.buttonsHistory.length;
    delayed.resolve(await load());
    await operation;
    expect(f.buttonsHistory).toHaveLength(count);
    expect(f.errors).toEqual([]);
});

test("ordinary Keep or Rename errors retain the existing generic save message without recovery refresh", async () => {
    const f = await fixture();
    f.manager.keepReplay = async () => { throw new ReplayStorageError("private storage error"); };
    const reads: boolean[] = [];
    const load = f.manager.loadList.bind(f.manager);
    f.manager.loadList = (force = false) => { reads.push(force); return load(force); };
    await f.keep("Renamed");
    expect(reads).toEqual([]);
    expect(f.errors).toEqual(["GUI:SaveReplayError"]);
});

// The real screen and manager run against a synchronous authored DOM sink.
// No real browser download or external file is produced by these cases.
function exportSink() {
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    const oldCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL")!;
    const oldRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL")!;
    const blobs = new Map<string, Blob>(), revoked: string[] = [], downloads: { href: string, filename: string }[] = [];
    const attached = new Set<any>();
    let failClick = false, createdAnchors = 0;
    const doc = {
        body: { appendChild(link: any) { attached.add(link); } },
        createElement(tag: string) {
            expect(tag).toBe("a");
            createdAnchors++;
            const attributes = new Map<string, string>();
            const link = {
                setAttribute(name: string, value: string) { attributes.set(name, value); },
                click() {
                    expect(attached.has(link)).toBe(true);
                    if (failClick) throw Error("Authored click failure");
                    downloads.push({ href: attributes.get("href")!, filename: attributes.get("download")! });
                },
                remove() { attached.delete(link); },
            };
            return link;
        },
    };
    Object.defineProperty(globalThis, "document", { configurable: true, value: doc });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => {
        const id = "blob:authored-export-" + (blobs.size + 1);
        blobs.set(id, blob); return id;
    } });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: (url: string) => { revoked.push(url); } });
    return { blobs, revoked, downloads, attached, created: () => createdAnchors, fail: () => { failClick = true; },
        dispose() {
            if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
            else delete (globalThis as any).document;
            Object.defineProperty(URL, "createObjectURL", oldCreate);
            Object.defineProperty(URL, "revokeObjectURL", oldRevoke);
        } };
}

function exportClick(f: Awaited<ReturnType<typeof fixture>>) {
    return f.buttons().find(v => v.label === "GUI:ExportReplay").onClick();
}

test("current replay Export downloads the admitted recording bytes and filename and owns URL until release", async () => {
    const f = await fixture(), sink = exportSink();
    try {
        const data = await f.storage.getReplayData(f.form().selectedReplay);
        await exportClick(f);
        expect(sink.downloads).toEqual([{ href: "blob:authored-export-1", filename: "A" + Replay.extension }]);
        expect(await sink.blobs.get("blob:authored-export-1")!.text()).toBe(data);
        expect(sink.attached.size).toBe(0);
        expect(sink.revoked).toEqual([]);
        await f.screen.onLeave();
        expect(sink.revoked).toEqual(["blob:authored-export-1"]);
    }
    finally { f.screen.destroy(); sink.dispose(); }
});

test("departed pending replay Export cannot download or revoke the newly entered view export URL", async () => {
    const f = await fixture(), sink = exportSink(), gate = deferred<string>();
    try {
        const read = f.manager.loadSerializedReplay.bind(f.manager);
        let first = true;
        f.manager.loadSerializedReplay = meta => { if (first) { first = false; return gate.promise; } return read(meta); };
        const stale = exportClick(f);
        await f.screen.onLeave();
        await f.screen.onEnter();
        f.select(f.b);
        await exportClick(f);
        gate.resolve("old view bytes");
        await stale;
        expect(sink.downloads).toEqual([{ href: "blob:authored-export-1", filename: "B" + Replay.extension }]);
        expect(sink.created()).toBe(1);
        expect(sink.revoked).toEqual([]);
        expect(sink.blobs.size).toBe(1);
        await f.screen.onLeave();
        expect(sink.revoked).toEqual(["blob:authored-export-1"]);
    }
    finally { f.screen.destroy(); sink.dispose(); }
});

test("out-of-order replay Export only publishes the latest still-current selected row", async () => {
    const f = await fixture(), sink = exportSink(), first = deferred<string>(), second = deferred<string>();
    try {
        f.manager.loadSerializedReplay = meta => meta.id === f.a ? first.promise : second.promise;
        const older = exportClick(f);
        f.select(f.b);
        const newer = exportClick(f);
        second.resolve("current recording");
        await newer;
        first.resolve("older recording");
        await older;
        expect(sink.downloads).toEqual([{ href: "blob:authored-export-1", filename: "B" + Replay.extension }]);
        expect(await sink.blobs.get("blob:authored-export-1")!.text()).toBe("current recording");
        expect(sink.created()).toBe(1);
        expect(sink.revoked).toEqual([]);
    }
    finally { f.screen.destroy(); sink.dispose(); }
});

test("stale replay Export rejection after departure does not publish an error or touch DOM", async () => {
    const f = await fixture(), sink = exportSink(), gate = deferred<string>();
    try {
        f.manager.loadSerializedReplay = () => gate.promise;
        const stale = exportClick(f);
        await f.screen.onLeave();
        await f.screen.onEnter();
        gate.reject(Error("authored stale storage refusal"));
        await stale;
        expect(f.errors).toEqual([]);
        expect(sink.downloads).toEqual([]);
        expect(sink.created()).toBe(0);
        expect(sink.revoked).toEqual([]);
    }
    finally { f.screen.destroy(); sink.dispose(); }
});

test("failed current replay Export removes its anchor and revokes only its new URL", async () => {
    const f = await fixture(), sink = exportSink();
    try {
        await exportClick(f);
        sink.fail();
        await exportClick(f);
        expect(sink.downloads).toHaveLength(1);
        expect(sink.attached.size).toBe(0);
        expect(sink.revoked).toEqual(["blob:authored-export-2"]);
        expect(f.errors).toEqual(["GUI:ReplayError"]);
        await f.screen.onLeave();
        expect(sink.revoked).toEqual(["blob:authored-export-2", "blob:authored-export-1"]);
    }
    finally { f.screen.destroy(); sink.dispose(); }
});
