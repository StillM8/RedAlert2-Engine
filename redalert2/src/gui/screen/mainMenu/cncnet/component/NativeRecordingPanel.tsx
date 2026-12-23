import React, { useEffect, useRef, useState } from 'react';
import {
    checkNativeEffectiveMap,
    compareNativeSetups,
    readNativeRecording,
    type NativeSetup,
} from '@/network/cncnet/CnCNetNativeReplay';

function Picker({ title, accept, onSelect }: { title: string; accept: string; onSelect: (f: File) => void }) {
    return (
        <label className="cncnet-file">
            {title}
            <input
                type="file"
                aria-label={title}
                accept={accept}
                onClick={(e) => {
                    e.currentTarget.value = '';
                }}
                onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    if (f) onSelect(f);
                }}
            />
        </label>
    );
}
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Unable to read recording.');
export function NativeRecordingPanel() {
    const [record, setRecord] = useState<NativeSetup>();
    const [status, setStatus] = useState(''),
        [comparison, setComparison] = useState(''),
        [map, setMap] = useState('');
    const active = useRef<{ reference?: AbortController; other?: AbortController; map: number }>({ map: 0 });
    useEffect(
        () => () => {
            active.current.reference?.abort();
            active.current.other?.abort();
            active.current.map++;
        },
        [],
    );
    async function open(side: 'reference' | 'other', file: File) {
        active.current[side]?.abort();
        const task = new AbortController();
        active.current[side] = task;
        const note = side === 'reference' ? setStatus : setComparison;
        if (side === 'reference') {
            active.current.other?.abort();
            active.current.map++;
            setRecord(undefined);
            setComparison('');
            setMap('');
        }
        note('Reading recording…');
        try {
            const r = await readNativeRecording(file, task.signal);
            if (task.signal.aborted) return;
            if (r.kind === 'unknown-version') {
                note('Recognized YRRP version ' + r.version + '; this reader supports version 1 only.');
                return;
            }
            if (side === 'reference') {
                setRecord(r);
                note('');
                return;
            }
            if (!record) return;
            const { different, unchecked } = compareNativeSetups(record, r);
            const outcome = different.length
                ? 'Setup differs: ' + different.join(', ') + '.'
                : unchecked.length
                  ? 'No difference in the comparable setup fields.'
                  : 'Recorded setup agrees: multiplayer settings, declared file list and generated map bytes.';
            note(
                outcome +
                    (unchecked.length ? ' Not checked: ' + unchecked.join(', ') + '.' : '') +
                    (!record.closedCleanly || !r.closedCleanly
                        ? ' At least one recording reports an unclean close.'
                        : '') +
                    ' Commands and simulation were not compared.',
            );
        } catch (e) {
            if (!task.signal.aborted) note(errorText(e));
        }
    }
    async function checkMap(file: File) {
        if (!record) return;
        const version = ++active.current.map;
        setMap('Checking generated map…');
        try {
            const matches = await checkNativeEffectiveMap(record, file);
            if (version === active.current.map)
                setMap(
                    matches
                        ? 'Generated map is byte-for-byte identical.'
                        : 'Generated map differs from the recording.',
                );
        } catch (e) {
            if (version === active.current.map) setMap(errorText(e));
        }
    }
    return (
        <section aria-label="Native recording setup">
            <h2>Native recording</h2>
            <p>
                Open a YR spawner recording (.yrpl) to inspect the setup used by that game. Nothing is
                uploaded. Orders and playback are not available.
            </p>
            <Picker title="Open native recording" accept="" onSelect={(f) => void open('reference', f)} />
            <p role="status">{status}</p>
            {record && (
                <>
                    <h3>{record.mapLabel || 'Recorded game'}</h3>
                    <p>
                        {record.packageLabel || 'Unspecified game package'} ·{' '}
                        {record.mode ||
                            (record.scenarioKind === 'campaign' ? 'Campaign' : 'Unspecified mode')}
                        {record.seed !== undefined ? ' · Seed ' + record.seed : ''}
                    </p>
                    {record.players.length > 0 && (
                        <p>
                            {record.players
                                .map(
                                    (p) =>
                                        p.name +
                                        (!p.slot ? ' (recorder)' : '') +
                                        (p.spectator ? ' [spectator]' : ''),
                                )
                                .join(' · ')}
                        </p>
                    )}
                    {record.trackedFiles && (
                        <p>{record.trackedFiles.size} game-file fingerprints declared by the recorder.</p>
                    )}
                    <p>
                        {record.closedCleanly
                            ? 'Header reports a clean close: ' +
                              record.frames +
                              ' recorded frames at ' +
                              record.fps +
                              ' FPS.'
                            : 'Incomplete recording: no verified total frame count.'}
                    </p>
                    {record.effectiveMap ? (
                        <>
                            <Picker
                                title="Compare generated spawnmap.ini"
                                accept=".ini,.map,.mpr,.yrm"
                                onSelect={(f) => void checkMap(f)}
                            />
                            <p role="status">
                                {map || 'Use the generated map from this match, not the original lobby map.'}
                            </p>
                        </>
                    ) : (
                        <p>
                            No generated map is embedded. Campaigns may load it from the installed game files.
                        </p>
                    )}
                    <Picker
                        title="Compare another native recording"
                        accept=""
                        onSelect={(f) => void open('other', f)}
                    />
                    <p role="status">{comparison}</p>
                </>
            )}
        </section>
    );
}
