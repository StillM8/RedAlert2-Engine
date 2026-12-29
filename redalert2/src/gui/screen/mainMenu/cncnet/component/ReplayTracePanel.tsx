import React, { useRef, useState } from 'react';
import {
    compareTraces,
    describeTraceResult,
    readTraceFile,
    type ReplayTrace,
} from '@/network/cncnet/CnCNetReplayTrace';
type Side = 'reference' | 'candidate';
export function ReplayTracePanel() {
    const [traces, setTraces] = useState<Partial<Record<Side, ReplayTrace>>>({}),
        [notes, setNotes] = useState<Partial<Record<Side, string>>>({});
    const version = useRef({ reference: 0, candidate: 0 });
    async function pick(side: Side, file: File) {
        const n = ++version.current[side];
        setTraces((prev) => ({ ...prev, [side]: undefined }));
        setNotes((prev) => ({ ...prev, [side]: 'Reading…' }));
        try {
            const t = await readTraceFile(file);
            if (n !== version.current[side]) return;
            setTraces((prev) => ({ ...prev, [side]: t }));
            setNotes((prev) => ({
                ...prev,
                [side]: t.header.source + ' · ' + t.header.build + ' · ticks 0–' + (t.frames.length - 1),
            }));
        } catch (e) {
            if (n === version.current[side])
                setNotes((prev) => ({
                    ...prev,
                    [side]: e instanceof Error ? e.message : 'Unable to read trace.',
                }));
        }
    }
    const report = React.useMemo(
        () =>
            traces.reference && traces.candidate
                ? describeTraceResult(compareTraces(traces.reference, traces.candidate))
                : undefined,
        [traces],
    );
    return (
        <section aria-label="Offline replay comparison">
            <h2>Replay traces</h2>
            <p>
                Compare two local .jsonl game traces, turn by turn. These are normalized observations, not native
                CnCNet replay files. Nothing is uploaded.
            </p>
            {(['reference', 'candidate'] as const).map((side) => {
                const title = side === 'reference' ? 'Reference trace' : 'Candidate trace';
                return (
                    <div key={side}>
                        <label className="cncnet-file">
                            {title}
                            <input
                                type="file"
                                accept=".jsonl,.ndjson"
                                aria-label={title}
                                onClick={(e) => {
                                    e.currentTarget.value = '';
                                }}
                                onChange={(e) => {
                                    const f = e.currentTarget.files?.[0];
                                    if (f) void pick(side, f);
                                }}
                            />
                        </label>
                        <p role="status">{notes[side]}</p>
                    </div>
                );
            })}
            {report && <p role="status">{report}</p>}
        </section>
    );
}
