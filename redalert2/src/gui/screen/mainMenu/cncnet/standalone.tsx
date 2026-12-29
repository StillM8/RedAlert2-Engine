import { createRoot } from 'react-dom/client';
import { CnCNet } from './component/CnCNet';

const host = document.getElementById('ra2web-root')!;
host.classList.add('cncnet-standalone');
document.title = 'CnCNet match tools | Open RTS Engine';
const back = new URL(window.location.href);
back.searchParams.delete('tool');
createRoot(host).render(
    <main>
        <header className="cncnet-standalone-header">
            <h1>CnCNet match tools</h1>
            <a href={back.pathname + back.search + back.hash}>Return to game</a>
        </header>
        <CnCNet />
    </main>,
);
