import { expect, test } from 'bun:test';
import { copyVerifiedSeedBody } from '@/shell/iosSeed';

function transfer(size: number, lengths: number[]) {
    let committed = 0, aborted = 0, received = 0;
    const receivedChunks: number[] = [];
    const source = new ReadableStream<Uint8Array>({ start(c) {
        for (const length of lengths) c.enqueue(new Uint8Array(length));
        c.close();
    } });
    const stream = new WritableStream<Uint8Array>({
        write(chunk) { received += chunk.byteLength; receivedChunks.push(chunk.byteLength); },
        close() { committed++; },
        abort() { aborted++; },
    });
    return { result: copyVerifiedSeedBody(source, stream, 'folder/file.bin', size),
        state: () => ({ committed, aborted, received, receivedChunks }) };
}

test('native file copies commit the exact streamed bytes, including empty assets', async () => {
    for (const chunks of [[], [1, 2, 3]]) {
        const size = chunks.reduce((a, b) => a + b, 0);
        const t = transfer(size, chunks);
        await t.result;
        expect(t.state()).toEqual({ committed: 1, aborted: 0, received: size, receivedChunks: chunks });
    }
});
test('short and long native file responses abort rather than closing a corrupt replacement', async () => {
    for (const chunks of [[], [1], [2, 4]]) {
        const t = transfer(3, chunks);
        await expect(t.result).rejects.toThrow(/Incorrect size.*folder\/file.bin.*expected 3/);
        expect(t.state().committed).toBe(0);
        expect(t.state().aborted).toBe(1);
    }
});
