import { describe, expect, test } from 'bun:test';
import { fetchOptionalStartupCsf } from '@/data/StartupCsf';

const table = (labels: number, payload = new Uint8Array(0)): Uint8Array => {
    const bytes = new Uint8Array(24 + payload.length);
    const header = new DataView(bytes.buffer);
    [0x43534620, 3, labels, labels, 0, 3].forEach((value, i) => header.setInt32(i * 4, value, true));
    bytes.set(payload, 24);
    return bytes;
};

describe('optional pre-import CSF', () => {
    test('SPA fallback bytes do not reach the table parser, even with a misleading binary content type', async () => {
        // The first 36 bytes reproduce both bogus integers logged by the old startup path.
        const html = '<!doctype html>\n<html lang="en">\n  <head></head></html>';
        const bytes = new TextEncoder().encode(html);
        const header = new DataView(bytes.buffer);
        expect(header.getInt32(8, true)).toBe(1952981093);
        expect(header.getInt32(32, true)).toBe(1008738314);
        for (const type of ['text/html', 'application/octet-stream']) {
            let requested = false;
            const result = await fetchOptionalStartupCsf('generalmd.csf', async (url, init) => {
                requested = true;
                expect(url).toBe('/generalmd.csf');
                expect(new Headers(init.headers).get('Accept')).toBe('application/octet-stream');
                return new Response(html, { headers: { 'Content-Type': type } });
            });
            expect(requested).toBe(true);
            expect(result).toBeUndefined();
        }
    });
    test('expected absence, invalid counts and truncated headers fall back; server faults remain diagnosable', async () => {
        for (const status of [404, 410]) {
            expect(await fetchOptionalStartupCsf('table.csf', async () => new Response('not found', { status }))).toBeUndefined();
        }
        for (const data of [table(0).slice(0, 23), table(1), table(-1), table(999999, new Uint8Array(12))]) {
            expect(await fetchOptionalStartupCsf('table.csf', async () => new Response(data))).toBeUndefined();
        }
        await expect(fetchOptionalStartupCsf('table.csf', async () => new Response('retry', { status: 503 }))).rejects.toThrow('503');
    });
    test('valid authored binary preserves both locale and label even if hosted with a generic content type', async () => {
        const label = 'GUI:FIXTURE', value = 'Café';
        const payload = new Uint8Array(12 + label.length + 8 + value.length * 2);
        const v = new DataView(payload.buffer);
        v.setInt32(0, 0x4c424c20, true); v.setInt32(4, 1, true); v.setInt32(8, label.length, true);
        payload.set(new TextEncoder().encode(label), 12);
        let offset = 12 + label.length;
        v.setInt32(offset, 0x53545220, true); v.setInt32(offset + 4, value.length, true);
        for (const c of value) { v.setUint16(offset + 8, ~c.charCodeAt(0) & 0xffff, true); offset += 2; }
        const parsed = await fetchOptionalStartupCsf('local.csf', async () => new Response(table(1, payload), {
            headers: { 'Content-Type': 'text/plain' },
        }));
        expect(parsed?.getIsoLocale()).toBe('fr-FR');
        expect(parsed?.data[label]).toBe(value);
    });
});
