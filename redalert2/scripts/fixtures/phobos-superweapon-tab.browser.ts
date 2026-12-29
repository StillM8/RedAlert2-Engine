// No retail assets. DOM buttons adapt real left-clicks to the shipping tab/card
// callbacks; the normal combatant UI routes the special through a real action queue.
import "@/setupThreeGlobal";
import { superWeaponTabBattle } from "../../src/test/helpers/PhobosSuperWeaponTab";
import { CombatantUi } from "@/gui/screen/game/CombatantUi";
import { SidebarTabs } from "@/gui/screen/game/component/hud/SidebarTabs";
import { SidebarCard } from "@/gui/screen/game/component/hud/SidebarCard";
import { ActionType } from "@/game/action/ActionType";
import { EventType } from "@/game/event/EventType";

const b = superWeaponTabBattle();
b.step(3); b.rebuild();
const launches: string[] = [];
b.game.events.subscribe(EventType.SuperWeaponActivate, e => launches.push(e.rules.name));
const ui = Object.assign(Object.create(CombatantUi.prototype), {
    game:b.game, player:b.local, actionQueue:(b.actions as any).actionQueue, actionFactory:(b.actions as any).actionFactory,
    worldInteraction:{isEnabled:() => true}, sound:{play(){}}, eva:{play(){}},
});
const images = Array.from({length:4}, () => ({width:16,height:16,numImages:1}));
const tabs = new SidebarTabs({
    sidebarModel:b.model, palette:null, tabSpacing:1, images,
    aggregatedImageData:{file:null, imageIndexes:new Map(images.map((i,n) => [i,n]))},
    strings:{get:k => k}, onTabClick:(tab:any) => b.model.selectTab(tab.id),
}).defineChildren();
// We need the card's slot-routing callbacks, not its renderer or image atlases.
const card = Object.assign(Object.create(SidebarCard.prototype), {
    slotHitboxes:[], pagingOffset:0, props:{slots:2,slotSize:{width:60,height:48},sidebarModel:b.model,
        onSlotClick:(e:any) => ui.handleSidebarSlotClick(e)},
});
const slots = card.defineChildren();
function button(text:string, click:(event:MouseEvent)=>void) {
    const btn = document.createElement("button"); btn.textContent=text; btn.onclick=click; document.body.append(btn);
}
tabs.forEach((tab,i) => button("Tab "+i, event => tab.props.onClick(event)));
slots.forEach((slot:any,i:number) => button("Slot "+i, event => slot.props.onClick(event)));
(window as any).tabFixture = {
    read(){return {tab:b.model.activeTab.id, names:b.model.activeTab.items.map(i=>i.target.rules.name), launches:launches.slice(),
        wire:b.replay.actionRecords.filter(r=>r.actionType===ActionType.ActivateSuperWeapon).map(r=>Array.from(r.data))};},
    step(ticks:number){b.step(ticks); b.model.updateSuperWeapons();},
};
