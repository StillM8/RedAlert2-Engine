import { NativeRecordingPanel } from './NativeRecordingPanel';
import { ReplayTracePanel } from './ReplayTracePanel';
import React, { useEffect, useRef, useState } from 'react';
import { List, ListItem } from '@/gui/component/List';
import { CnCNetMasterClient, type CnCNetTunnel } from '@/network/cncnet/CnCNetMasterClient';
import { CnCNetStatusClient } from '@/network/cncnet/CnCNetStatusClient';
import {
    checkLocalOriginalMap,
    compareCnCNetLaunches,
    compareLocalGeneratedMaps,
    validateGeneratedMap,
    readLocalLaunchFile,
    type LaunchCheck,
} from '@/network/cncnet/CnCNetLaunchCheck';
import { localBridgePlan } from '@/network/cncnet/CnCNetGameDatagram';
function PickFile({ label, accept, picked }: { label: string; accept: string; picked: (file: File) => void }) {
    return (
        <label className="cncnet-file">
            {label}
            <input
                type="file"
                aria-label={label}
                accept={accept}
                onClick={(e) => {
                    e.currentTarget.value = '';
                }}
                onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    if (f) picked(f);
                }}
            />
        </label>
    );
}
const failure = (e: unknown) => (e instanceof Error ? e.message : 'Unable to read this file.');
function LaunchPanel() {
    const [launch, setLaunch] = useState<LaunchCheck>(),
        [message, setMessage] = useState(''),
        [peer, setPeer] = useState(''),
        [map, setMap] = useState(''),
        [generated, setGenerated] = useState<File>(),
        [generatedStatus, setGeneratedStatus] = useState('');
    const generatedCheck = useRef<AbortController | undefined>(undefined);
    useEffect(() => () => generatedCheck.current?.abort(), []);
    // Prevent a slow earlier file read from replacing the result for a newer selection.
    const latest = useRef({ launch: 0, peer: 0, map: 0 });
    async function open(f: File) {
        const n = ++latest.current.launch;
        ++latest.current.peer;
        ++latest.current.map;
        setLaunch(undefined);
        setMessage('Reading…');
        setPeer('');
        setMap('');
        generatedCheck.current?.abort();
        setGenerated(undefined);
        setGeneratedStatus('');
        try {
            const parsed = await readLocalLaunchFile(f);
            if (n === latest.current.launch) {
                setLaunch(parsed);
                setMessage('');
            }
        } catch (e) {
            if (n === latest.current.launch) setMessage(failure(e));
        }
    }
    async function comparePeer(f: File) {
        if (!launch) return;
        const n = ++latest.current.peer;
        generatedCheck.current?.abort();
        setGenerated(undefined);
        setGeneratedStatus('');
        setPeer('Checking…');
        try {
            const { differences, unchecked } = compareCnCNetLaunches(launch, await readLocalLaunchFile(f));
            if (n !== latest.current.peer) return;
            setPeer(
                (differences.length
                    ? 'Mismatch: ' +
                      differences.slice(0, 8).join(', ') +
                      (differences.length > 8 ? ' (and ' + (differences.length - 8) + ' more)' : '') +
                      '.'
                    : 'No disagreement in the compared fields.') +
                    (unchecked.length ? ' Not checked: ' + unchecked.join(', ') + '.' : ''),
            );
        } catch (e) {
            if (n === latest.current.peer) setPeer(failure(e));
        }
    }
    async function compareMap(f: File) {
        if (!launch) return;
        const n = ++latest.current.map;
        setMap('Checking…');
        try {
            const ok = await checkLocalOriginalMap(launch, f);
            if (n === latest.current.map)
                setMap(ok ? 'Original map matches this launch file.' : 'Mismatch: the original map bytes differ.');
        } catch (e) {
            if (n === latest.current.map) setMap(failure(e));
        }
    }
    function openGenerated(file: File) {
        generatedCheck.current?.abort();
        setGenerated(undefined);
        setGeneratedStatus('');
        try {
            validateGeneratedMap(file);
            setGenerated(file);
            setGeneratedStatus('First generated map ready. Choose the other player’s generated map.');
        } catch (e) {
            setGeneratedStatus(failure(e));
        }
    }
    async function compareGenerated(file: File) {
        if (!generated) return;
        generatedCheck.current?.abort();
        const task = new AbortController();
        generatedCheck.current = task;
        setGeneratedStatus('Comparing generated maps…');
        try {
            const matches = await compareLocalGeneratedMaps(generated, file, task.signal);
            if (!task.signal.aborted) setGeneratedStatus(matches
                ? 'Generated maps are byte-for-byte identical.'
                : 'Mismatch: the effective generated maps differ, even if the original map matches.');
        } catch (e) {
            if (!task.signal.aborted) setGeneratedStatus(failure(e));
        }
    }
    return (
        <section aria-label="Local match check">
            <h2>Local match check</h2>
            <p>
                Open the <strong>spawn.ini</strong> written by your CnCNet launcher. Files stay on this device.
                This does not join a lobby or start a game.
            </p>
            <PickFile label="Open spawn.ini" accept=".ini" picked={open} />
            <p role="status">{message}</p>
            {launch && (
                <>
                    <h3>{launch.mapName}</h3>
                    <p>
                        {launch.gameMode} · Game {launch.session.gameId} · Seed {launch.seed} · Game protocol{' '}
                        {launch.session.protocol}
                    </p>
                    <p>
                        {launch.players
                            .map(
                                (p, i) =>
                                    p.name +
                                    (!i ? (launch.session.isHost ? ' (you, host)' : ' (you)') : '') +
                                    (p.spectator ? ' [spectator]' : ''),
                            )
                            .join(' · ')}{' '}
                        · {launch.aiCount} AI
                    </p>
                    {localBridgePlan(launch) && (
                        <p>
                            Local launcher bridge configured for {launch.players.length - 1}{' '}
                            {launch.players.length === 2 ? 'peer' : 'peers'}. Not connected.
                        </p>
                    )}
                    <PickFile label="Compare original map" accept=".map,.mpr,.yrm,.ini" picked={compareMap} />
                    <p role="status">
                        {map ||
                            (launch.mapSha1
                                ? 'Select the unmodified map, not spawnmap.ini.'
                                : 'No usable map fingerprint in this launch file.')}
                    </p>
                    <PickFile label="Compare another player’s spawn.ini" accept=".ini" picked={comparePeer} />
                    <p role="status">{peer}</p>
                    <section aria-label="Effective generated map comparison">
                        <h3>Effective generated maps</h3>
                        <p>Each player's generated spawnmap.ini contains mode and map modifications. A matching
                            original map fingerprint or spawn.ini alone does not establish that these files agree.</p>
                        <PickFile label="Open generated spawnmap.ini" accept=".ini,.map,.yrm,.mpr" picked={openGenerated} />
                        {generated && <PickFile label="Compare peer generated spawnmap.ini" accept=".ini,.map,.yrm,.mpr" picked={compareGenerated} />}
                        <p role="status">{generatedStatus || 'Generated map pair not compared.'}</p>
                    </section>
                </>
            )}
        </section>
    );
}
function Directory() {
    const [items, setItems] = useState<CnCNetTunnel[]>([]),
        [chosen, setChosen] = useState(''),
        [status, setStatus] = useState(''),
        [busy, setBusy] = useState(false);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    async function list() {
        setBusy(true);
        setChosen('');
        setStatus('Loading directory…');
        setItems([]);
        try {
            const [t, s] = await Promise.all([
                new CnCNetMasterClient().listTunnels(),
                new CnCNetStatusClient().getStatus().catch(() => undefined),
            ]);
            if (mounted.current) {
                setItems(t);
                setStatus(
                    t.length + ' tunnels listed' + (s ? ' · ' + s.total + ' players online across CnCNet.' : '.'),
                );
            }
        } catch (e) {
            if (mounted.current) setStatus('Directory unavailable. ' + failure(e));
        } finally {
            if (mounted.current) setBusy(false);
        }
    }
    return (
        <section aria-label="Tunnel directory">
            <h2>Tunnel directory</h2>
            <p>A tunnel relays packets. It is not a room or a match.</p>
            <button type="button" disabled={busy} onClick={list}>
                Load public tunnel list
            </button>
            <p role="status">{status}</p>
            {!!items.length && (
                <List className="cncnet-tunnels">
                    {items.map((t) => {
                        const id = t.address + ':' + t.port;
                        return (
                            <ListItem key={id} selected={chosen === id}>
                                <button type="button" onClick={() => setChosen(id)}>
                                    {t.name} · {t.country || '?'} · {t.clients}/{t.maxClients}
                                </button>
                            </ListItem>
                        );
                    })}
                </List>
            )}
            {chosen && <p role="status">Selected {chosen}. No connection opened.</p>}
        </section>
    );
}
export function CnCNet() {
    const [page, setPage] = useState<'launch' | 'directory' | 'traces' | 'native'>('launch');
    return (
        <div className="cncnet-panel">
            <nav aria-label="CnCNet tools">
                <button type="button" aria-pressed={page === 'launch'} onClick={() => setPage('launch')}>
                    Match files
                </button>
                <button type="button" aria-pressed={page === 'native'} onClick={() => setPage('native')}>
                    Native recording
                </button>
                <button type="button" aria-pressed={page === 'traces'} onClick={() => setPage('traces')}>
                    Replay traces
                </button>
                <button type="button" aria-pressed={page === 'directory'} onClick={() => setPage('directory')}>
                    Server directory
                </button>
            </nav>
            <div hidden={page !== 'launch'}>
                <LaunchPanel />
            </div>
            <div hidden={page !== 'native'}>
                <NativeRecordingPanel />
            </div>
            <div hidden={page !== 'traces'}>
                <ReplayTracePanel />
            </div>
            {page === 'directory' && <Directory />}
            <p className="cncnet-note">
                Retail multiplayer is not supported yet. Lobby identity, mod content and simulation agreement
                cannot be verified from these files alone.
            </p>
        </div>
    );
}
