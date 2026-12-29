// Offline launcher tools must also work before the player imports any retail files.
// Exactly one entry is mounted; normal startup preserves the game's original initialization order.
const isCnCNetTools = new URLSearchParams(location.search).get('tool') === 'cncnet';
// Legacy effect modules read window.THREE at evaluation time; a production chunk loader
// can evaluate them before a sibling side-effect import unless this order is explicit.
const entry = isCnCNetTools
    ? import('./gui/screen/mainMenu/cncnet/standalone')
    : import('./setupThreeGlobal').then(() => import('./startGame'));
entry.catch((err) => {
    console.error('Unable to start Open RTS Engine', err);
    const host = document.getElementById('root');
    if (host) host.textContent = 'The application could not start. Please reload.';
});
export {};
