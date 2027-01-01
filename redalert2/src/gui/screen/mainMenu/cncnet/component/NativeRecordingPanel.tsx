import React, { useEffect, useRef, useState } from 'react';
import {
    checkNativeEffectiveMap,
    compareNativeSetups,
    readNativeRecording,
    type NativeSetup,
} from '@/network/cncnet/CnCNetNativeReplay';

import { compareNativeFrameHashes, describeNativeFrameHashComparison, requireComparableNativeHashSetups } from '@/network/cncnet/CnCNetNativeFrameHashes';
import { nativeSamplePhase, MP_PHASE } from '@/network/cncnet/CnCNetNativeHouseParity';
import { describeOrder, readNativeEvents, type NativeTimeline } from '@/network/cncnet/CnCNetNativeEvents';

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
    const referenceFile = useRef<File | undefined>(undefined);
    const comparedRecording = useRef<{file:File; setup:NativeSetup} | undefined>(undefined);
    const [hasComparedRecording,setHasComparedRecording]=useState(false);
    const [hashStatus,setHashStatus]=useState('');
    const [timeline, setTimeline] = useState<NativeTimeline>();
    const [eventStatus, setEventStatus] = useState('');
    const [record, setRecord] = useState<NativeSetup>();
    const [status, setStatus] = useState(''),
        [comparison, setComparison] = useState(''),
        [map, setMap] = useState('');
    const active = useRef<{
        reference?: AbortController;
        events?: AbortController;
        hashes?: AbortController;
        other?: AbortController;
        map: number;
    }>({ map: 0 });
    useEffect(
        () => () => {
            active.current.reference?.abort();
            active.current.events?.abort();
            active.current.hashes?.abort();
            active.current.other?.abort();
            active.current.map++;
        },
        [],
    );
    async function open(side: 'reference' | 'other', file: File) {
        active.current[side]?.abort();
        active.current.hashes?.abort();
        comparedRecording.current=undefined;
        setHasComparedRecording(false);
        setHashStatus('');
        const task = new AbortController();
        active.current[side] = task;
        const note = side === 'reference' ? setStatus : setComparison;
        if (side === 'reference') {
            active.current.events?.abort();
            active.current.other?.abort();
            active.current.map++;
            referenceFile.current = undefined;
            setTimeline(undefined);
            setEventStatus('');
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
                referenceFile.current = file;
                setRecord(r);
                note('');
                return;
            }
            if (!record) return;
            comparedRecording.current={file,setup:r};
            setHasComparedRecording(true);
            const { different, unchecked } = compareNativeSetups(record, r);
            const outcome = different.length
                ? 'Setup differs: ' + different.join(', ') + '.'
                : unchecked.length
                  ? 'No difference in the comparable setup fields.'
                  : 'Recorded setup agrees: initial simulation fields, multiplayer settings, declared file list and generated map bytes.';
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
    async function compareHashes() {
        const a=record, file=referenceFile.current, b=comparedRecording.current;
        if(!a||!file||!b)return;
        active.current.hashes?.abort();
        const task=new AbortController();
        active.current.hashes=task;
        setHashStatus('Reading recorded state checksums…');
        try {
            requireComparableNativeHashSetups(a,b.setup);
            // Read sequentially to keep bounded decompression buffers from
            // both files from accumulating at the same time.
            const first=await readNativeEvents(file,task.signal,'state-hashes');
            const second=await readNativeEvents(b.file,task.signal,'state-hashes');
            if(task.signal.aborted)return;
            if(first.kind!=='timeline'||second.kind!=='timeline')throw Error('Unsupported recording version.');
            setHashStatus(describeNativeFrameHashComparison(compareNativeFrameHashes(a,first,b.setup,second)));
        } catch(e) {
            if(!task.signal.aborted)setHashStatus(errorText(e));
        }
    }
    async function inspectEvents() {
        const file = referenceFile.current;
        if (!file) return;
        active.current.events?.abort();
        const task = new AbortController();
        active.current.events = task;
        setTimeline(undefined);
        setEventStatus('Reading recorded events…');
        try {
            const result = await readNativeEvents(file, task.signal);
            if (task.signal.aborted) return;
            if (result.kind === 'unknown-version') throw new Error('Unsupported recording version.');
            setTimeline(result);
            setEventStatus('');
        } catch (e) {
            if (!task.signal.aborted) setEventStatus(errorText(e));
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
                Open a YR spawner recording (.yrpl or .yrrp) to see its setup and inspect recorded orders. The
                file stays on this device. This does not play the match.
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
                    <p>{record.recordedStart
                        ? 'Recorded initial simulation fields available (engine seed, object counter, randomizer and recorded speed).'
                        : 'Recorded initial simulation fields unavailable or invalid; no complete startup comparison.'}</p>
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
                            ? 'Header reports a clean close: last recorded frame ' +
                              record.frames +
                              ' at ' +
                              record.fps +
                              ' FPS.'
                            : 'Incomplete recording: no verified total frame count.'}
                    </p>
                    <button type="button" onClick={() => void inspectEvents()}>
                        Inspect recorded orders
                    </button>
                    <p role="status">{eventStatus}</p>
                    {timeline && (
                        <section aria-label="Recorded orders">
                            <h3>Recorded orders</h3>
                            <p>
                                {timeline.decodedOrders} decoded orders · {timeline.events} total events ·{' '}
                                {timeline.records} recorded frames.
                            </p>
                            <p>
                                {timeline.otherEvents} other events, including {timeline.extensionEvents}{' '}
                                unknown extensions. These are recorded inputs, not verified match outcomes.
                            </p>
                            {timeline.selectionTriggerCount > 0 && (
                                <p>{timeline.selectionTriggerCount} recorded selection-trigger inputs outside the normal
                                    event queue. They are not implemented in project order rehearsals.</p>
                            )}
                            {timeline.droppedHouseCount > 0 && (
                                <section aria-label="Recorded dropped houses">
                                    <h4>Recorded dropped houses</h4>
                                    <p>{timeline.droppedHouseCount} recorded lifecycle inputs outside the normal
                                        event queue. They are not implemented in project order rehearsals.</p>
                                    <ul>{timeline.droppedHouses.map((d,index) => (
                                        <li key={index}>Frame {d.capture} · house {d.house} · flagged frame {d.flaggedFrame}</li>
                                    ))}</ul>
                                    {timeline.droppedHouseCount > timeline.droppedHouses.length &&
                                        <p>Showing the first {timeline.droppedHouses.length} dropped-house records.</p>}
                                </section>
                            )}
                            {timeline.preview.length > 0 && (
                                <ol>
                                    {timeline.preview.map((o, index) => (
                                        <li key={index}>
                                            Frame {o.capture} · house {o.house} · {o.name}:{' '}
                                            {describeOrder(o.action)}
                                            {o.execute !== o.capture ? ' (scheduled ' + o.execute + ')' : ''}
                                        </li>
                                    ))}
                                </ol>
                            )}

                            {!!timeline.houseSampleCount && (
                                <section aria-label="Recorded house samples">
                                    <h4>Recorded house samples</h4>
                                    <p>{timeline.houseSampleCount} recorded house samples. {nativeSamplePhase(record) === MP_PHASE
                                        ? 'Multiplayer: after logic, before the recorded order queue.'
                                        : 'Sample phase is not verified for comparison.'} Numeric observations only, not a simulated result.</p>
                                    <ul>{timeline.houseSamples?.map(sample => (
                                        <li key={sample.frame + ':' + sample.house}>
                                            Frame {sample.frame} · house {sample.house} · credits {sample.values.credits}
                                            {' · buildings ' + sample.values.buildings + ' · units ' + sample.values.units}
                                        </li>
                                    ))}</ul>
                                    {timeline.houseSampleCount > (timeline.houseSamples?.length ?? 0) &&
                                        <p>Showing the first {timeline.houseSamples?.length} sampled houses.</p>}
                                </section>
                            )}
                            {timeline.decodedOrders > timeline.preview.length && (
                                <p>Showing the first {timeline.preview.length} decoded orders.</p>
                            )}
                        </section>
                    )}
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
                    {hasComparedRecording && (
                        <>
                            <button type="button" onClick={() => void compareHashes()}>
                                Compare recorded state checksums
                            </button>
                            <p role="status">{hashStatus}</p>
                        </>
                    )}
                </>
            )}
        </section>
    );
}
