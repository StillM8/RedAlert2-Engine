/**
 * TEMPORARY (not for commit): measure the Ares capability catalog so the
 * remaining compatibility gap is measured rather than asserted.
 */
import { ARES_IMPLEMENTATION_CAPABILITIES } from '../src/extensions/ares/AresFeatureCatalog';

type Status = 'missing' | 'partial' | 'complete';

const axes = [
    'parserStatus',
    'normalizedModelStatus',
    'runtimeStatus',
    'aiStatus',
    'presentationStatus',
    'saveLoadStatus',
    'multiplayerStatus',
] as const;

const counts: Record<string, Record<Status, number>> = {};
for (const axis of axes) counts[axis] = { missing: 0, partial: 0, complete: 0 };

const rows: { id: string; title: string; runtime: Status; gaps: string[]; notes: string }[] = [];

for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
    const gaps: string[] = [];
    for (const axis of axes) {
        const value = f[axis] as Status;
        counts[axis][value]++;
        if (value !== 'complete') gaps.push(`${axis.replace('Status', '')}=${value}`);
    }
    rows.push({
        id: f.id,
        title: f.title,
        runtime: f.runtimeStatus as Status,
        gaps,
        notes: f.notes ?? '',
    });
}

const total = ARES_IMPLEMENTATION_CAPABILITIES.length;
console.log(`Implemented/attempted Ares capabilities: ${total}\n`);
console.log('Per-axis:');
for (const axis of axes) {
    const c = counts[axis];
    console.log(`  ${axis.replace('Status', '').padEnd(16)} complete=${String(c.complete).padStart(3)}  partial=${String(c.partial).padStart(3)}  missing=${String(c.missing).padStart(3)}   (${((c.complete / total) * 100).toFixed(0)}% complete)`);
}

const completeEverywhere = rows.filter((r) => r.gaps.length === 0);
console.log(`\nComplete on every axis: ${completeEverywhere.length}/${total}`);
completeEverywhere.forEach((r) => console.log(`  ${r.id}`));

console.log('\n--- Capabilities with remaining gaps ---');
for (const r of rows.filter((r) => r.gaps.length > 0).sort((a, b) => a.gaps.length - b.gaps.length)) {
    console.log(`  ${r.id.padEnd(40)} ${r.gaps.join(' ')}`);
}
