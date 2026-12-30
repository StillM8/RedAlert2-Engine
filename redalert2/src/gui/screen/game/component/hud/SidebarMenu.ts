import * as THREE from "three";
import { jsx, createRef } from "@/gui/jsx/jsx";
import { MenuButton } from "@/gui/component/MenuButton";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { UiComponent, UiComponentProps } from "@/gui/jsx/UiComponent";
type SidebarMenuButton = {
    label: string;
    disabled?: boolean;
    isBottom?: boolean;
    onClick?: () => void;
};
type SidebarMenuProps = UiComponentProps & {
    buttons: SidebarMenuButton[];
    buttonImg: any;
    buttonPal?: any;
    menuHeight: number;
};
export class SidebarMenu extends UiComponent<SidebarMenuProps> {
    private readonly heldButtonReleases = new Set<(event: MouseEvent) => void>();
    createUiObject(): UiObject {
        return new UiObject(new THREE.Object3D(), new HtmlContainer());
    }
    defineChildren() {
        return this.props.buttons.map((btn, idx) => this.createButton(btn, idx));
    }
    createButton(btn: SidebarMenuButton, idx: number) {
        const img = this.props.buttonImg;
        let pos = { x: 0, y: idx * img.height };
        if (btn.isBottom) {
            pos.y = this.props.menuHeight - img.height;
        }
        const box = { x: pos.x, y: pos.y, width: img.width, height: img.height };
        const spriteRef = createRef<any>();
        const upHandler = (event: MouseEvent) => {
            if (event.button !== 0) return;
            document.removeEventListener("mouseup", upHandler);
            this.heldButtonReleases.delete(upHandler);
            spriteRef.current?.setFrame(0);
        };
        return jsx("fragment", null, jsx("sprite", {
            image: img,
            palette: this.props.buttonPal,
            x: pos.x,
            y: pos.y,
            ref: spriteRef,
        }), jsx(HtmlView, {
            component: MenuButton,
            props: {
                buttonConfig: { label: btn.label, disabled: !!btn.disabled },
                box: { x: box.x, y: box.y, width: box.width, height: box.height },
                onMouseDown: (e: any) => {
                    if (e.button !== 0 || this.heldButtonReleases.has(upHandler) || !spriteRef.current) return;
                    spriteRef.current.setFrame(1);
                    this.heldButtonReleases.add(upHandler);
                    document.addEventListener("mouseup", upHandler);
                },
                onClick: (e: any) => {
                    btn.onClick && btn.onClick();
                },
            },
        }));
    }
    onDispose(): void {
        // Menu navigation can destroy this component before a held pointer
        // releases; do not retain callbacks to the destroyed art.
        this.heldButtonReleases.forEach(handler => document.removeEventListener("mouseup", handler));
        this.heldButtonReleases.clear();
    }
}
export default SidebarMenu;
