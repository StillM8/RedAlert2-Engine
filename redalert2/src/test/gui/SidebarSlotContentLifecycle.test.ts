import { expect, test } from "bun:test";
import { SidebarCard } from "@/gui/screen/game/component/hud/SidebarCard";
import { SidebarItemStatus } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";

function fixture() {
    const card = Object.create(SidebarCard.prototype) as any;
    const render = () => {
        const obj = { visible: true };
        return { get3DObject: () => obj, setVisible: (v: boolean) => obj.visible = v,
            setFrame() {}, setPalette() {}, setLightMult() {}, setOpacity() {} };
    };
    const containers = [0, 1].map(() => ({ tooltip: "", setTooltip(v: string) { this.tooltip = v; } }));
    const outline = { visible: false, position: [0, 0], setVisible(v: boolean) { this.visible = v; },
        setPosition(x: number,y: number) { this.position = [x,y]; } };
    card.props = { slots:2, slotSize:{width:60,height:48}, cameoNameToIdMap:new Map([["a.shp",0],["b.shp",1]]), cameoPalettes:new Map(), strings:{get:(v:string)=>v} };
    const item = (name:string, cost:number,disabled=false) => ({ target:{rules:{uiName:name,cost}}, cameo:name.toLowerCase(), disabled, status:SidebarItemStatus.Idle, quantity:0 });
    card.props.sidebarModel = {activeTab:{items:[item("a",100),item("b",200)]}};
    Object.assign(card,{slotObjects:[render(),render()],pcxSlotObjects:[],progressOverlays:[render(),render()],
        labelObjects:[render(),render()],quantityObjects:[render(),render()],tagObjects:[render(),render()],
        slotContainers:containers,slotOutline:outline,pagingOffset:0,visible:true,hoverSlotIndex:1});
    return {card,containers,outline,item,update(items:any[]) { card.props.sidebarModel.activeTab.items=items;card.updateSlots(items,2); }};
}

test("hovered sidebar slot loses its old tooltip and highlight when its item disappears",()=>{
    const {card,containers,outline,item,update}=fixture();
    update([item("a",100),item("b",200)]);
    expect(containers.map(c=>c.tooltip)).toEqual(["a\n$100","b\n$200"]);
    expect(outline).toMatchObject({visible:true,position:[63,0]});
    update([item("a",100)]);
    expect(containers.map(c=>c.tooltip)).toEqual(["a\n$100",""]);
    expect(outline.visible).toBe(false);
    expect(card.slotObjects[1].get3DObject().visible).toBe(false);
});

test("stationary hovered sidebar slot tracks disable, newly available item, and actual menu hiding",()=>{
    const {card,containers,outline,item,update}=fixture();
    update([item("a",100),item("b",200,true)]);
    expect(outline.visible).toBe(false);expect(containers[1].tooltip).toBe("b\n$200");
    update([item("a",100),item("b",250)]);
    expect(outline.visible).toBe(true);expect(containers[1].tooltip).toBe("b\n$250");
    card.hide();expect(outline.visible).toBe(false);
    card.show();update([item("a",100),item("b",250)]);expect(outline.visible).toBe(false);
});

test("scrolling replaces the exact cell tooltip, visibility and disabled feedback without moving the pointer",()=>{
    const {card,containers,outline,item,update}=fixture();
    update([item("a",100),item("b",200),item("a",300),item("b",400,true)]);
    expect(outline.visible).toBe(true);
    expect(card.pageDown()).toBe(true);expect(containers.map(c=>c.tooltip)).toEqual(["a\n$300","b\n$400"]);
    expect(outline.visible).toBe(false);
    expect(card.pageUp()).toBe(true);expect(containers.map(c=>c.tooltip)).toEqual(["a\n$100","b\n$200"]);
    expect(outline.visible).toBe(true);
});
