import type { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
import type { Screen } from '@/gui/screen/Controller';
import type { Strings } from '@/data/Strings';
import type { JsxRenderer } from '@/gui/jsx/JsxRenderer';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { jsx } from '@/gui/jsx/jsx';
import { CnCNet } from './component/CnCNet';
export class CnCNetScreen implements Screen {
    public title = 'CnCNet';
    private controller!: MainMenuController;
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    constructor(
        private strings: Strings,
        private jsxRenderer: JsxRenderer,
    ) {}
    onEnter(): void {
        this.controller.toggleMainVideo(false);
        const [view] = this.jsxRenderer.render(jsx(HtmlView, { component: CnCNet, props: {} }));
        this.controller.setMainComponent(view);
        this.controller.setSidebarButtons([
            {
                label: this.strings.has('GUI:Back') ? this.strings.get('GUI:Back') : 'Back',
                isBottom: true,
                onClick: () => this.controller.popScreen(),
            },
        ]);
        this.controller.showSidebarButtons();
    }
    async onLeave(): Promise<void> {
        this.controller.setMainComponent();
        await this.controller.hideSidebarButtons();
    }
}
