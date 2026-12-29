import { useRef, useState } from 'react';
import { persistContentSelection } from '../content/ContentRegistry';
import { canPickGameDirectoryFromShell, pickGameDirectoryFromShell } from './nativeShell';

/** A failed native import happens before Application.main, so the usual
 * resource chooser cannot be used. Never start a game with a partial seed. */
export default function NativeSeedRecovery({ reason }: { reason: string }) {
    const busy = useRef(false);
    const [picking, setPicking] = useState(false);
    const [message, setMessage] = useState(reason);
    async function chooseFolder() {
        if (busy.current) return;
        busy.current = true;
        setPicking(true);
        setMessage('Choose your original game folder.');
        let reloading = false;
        try {
            const imported = await pickGameDirectoryFromShell(progress => {
                setMessage(progress.phase === 'scanning' ? 'Checking the selected folder…'
                    : `Copying game files: ${progress.copiedFiles} of ${progress.totalFiles}`);
            });
            if (imported) {
                // The replacement may be a different game/profile. Match the
                // normal first-run chooser: redetect it on the next boot.
                persistContentSelection(undefined);
                reloading = true;
                window.location.reload();
                return;
            }
            setMessage(reason); // Picker cancellation does not discard the failure or installation.
        } catch (error) {
            setMessage(error instanceof Error ? error.message : String(error));
        } finally {
            if (!reloading) { busy.current = false; setPicking(false); }
        }
    }
    const hasPicker = canPickGameDirectoryFromShell();
    return <main aria-labelledby="seed-failed-title" style={{ position: 'fixed', inset: 0,
        zIndex: 99999, overflow: 'auto', background: '#121619', color: '#fff',
        font: '16px system-ui, sans-serif', padding: 'max(16px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) 16px max(24px, env(safe-area-inset-left))' }}>
        <h1 id="seed-failed-title" style={{ fontSize: '1.4em' }}>Couldn’t prepare your game files</h1>
        <p role="status" aria-live="polite" style={{ overflowWrap: 'anywhere' }}>{message}</p>
        <p>Check that there is free space on this device, then retry. {hasPicker && 'You can also select a different copy of your game folder.'}</p>
        <button type="button" disabled={picking} onClick={() => window.location.reload()} style={{ minHeight: 44, marginRight: 12 }}>Retry</button>
        {hasPicker && <button type="button" disabled={picking} onClick={chooseFolder} style={{ minHeight: 44 }}>Choose game folder</button>}
    </main>;
}
