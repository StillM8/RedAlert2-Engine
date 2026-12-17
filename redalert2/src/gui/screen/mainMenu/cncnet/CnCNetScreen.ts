import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { jsx } from '@/gui/jsx/jsx';
import { CnCNet } from '@/gui/screen/mainMenu/cncnet/component/CnCNet';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import type { CnCNetTunnel } from '@/network/cncnet/CnCNetMasterClient';

/**
 * The C&C Net screen.
 *
 * The screen lists the servers the C&C Net service publishes and lets the
 * player pick one. The list is the service's own, read in the form the
 * C&C Net client reads, so the two agree about which servers exist.
 */
export class CnCNetScreen extends MainMenuScreen {
    public title: string = "";
    private readonly strings: any;
    private readonly jsxRenderer: any;
    private readonly disposables = new CompositeDisposable();
    /** The tunnel the player chose, when they have chosen one. */
    public selectedTunnel?: CnCNetTunnel;

    constructor(strings: any, jsxRenderer: any) {
        super();
        this.strings = strings;
        this.jsxRenderer = jsxRenderer;
        this.title = strings.get('GUI:CnCNet') || 'C&C Net';
    }

    private initView(): void {
        const [component] = this.jsxRenderer.render(jsx(HtmlView, {
            innerRef: (ref: any) => { this.component = ref; },
            component: CnCNet,
            props: {
                strings: this.strings,
                onSelectTunnel: (tunnel: CnCNetTunnel) => { this.selectedTunnel = tunnel; },
            },
        }));
        this.controller.setMainComponent(component);
    }

    private component?: any;

    show(): void {
        this.initView();
    }

    dispose(): void {
        this.disposables.dispose();
    }
}
