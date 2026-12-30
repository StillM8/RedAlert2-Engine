import {expect,test} from "bun:test";
import type {ComponentProps, ReactElement} from "react";
import {ModSelectionRow} from "@/gui/screen/mainMenu/modSel/ModSel";
import {ListItem} from "@/gui/component/List";

function fixture(supported=true, selected=false, active=false) {
    const mod={id:"authored",name:"Authored mod",supported,status:0,meta:{}};
    const calls: Array<[typeof mod, boolean | undefined]>=[];
    const strings={get:()=> "Unsupported"};
    // Invoke both pure production components so the assertions inspect the
    // actual DOM element props rather than merely a declared React wrapper.
    const row=ModSelectionRow({mod,strings,selected,active,onSelectMod:(m,d)=>calls.push([m,d])}) as ReactElement<ComponentProps<typeof ListItem>>;
    expect(row.type).toBe(ListItem);
    const button=ListItem(row.props) as ReactElement<any>;
    return {mod,calls,button};
}
function key(button:any, key:string, repeat=false) {
    let prevented=0;
    button.props.onKeyDown({key,repeat,preventDefault(){prevented++;}});
    return prevented;
}
test("actual Mods row can be tab-focused and Enter or Space selects without launching",()=>{
    const {mod,calls,button}=fixture();
    expect(button.type).toBe("div");
    expect(button.props).toMatchObject({role:"button",tabIndex:0,"aria-pressed":false});
    expect(button.props.className).toBe("list-item");
    expect(key(button,"Enter")).toBe(1);
    expect(key(button," ")).toBe(1);
    expect(calls).toEqual([[mod,undefined],[mod,undefined]]);
});
test("repeated activation keys cannot repeatedly select, unrelated keys retain ordinary behavior",()=>{
    const {calls,button}=fixture();
    expect(key(button,"Enter",true)).toBe(1);
    expect(key(button," ",true)).toBe(1);
    for(const k of ["Tab","ArrowDown","Escape","a"]) expect(key(button,k)).toBe(0);
    expect(calls).toEqual([]);
});
test("unsupported and active package details remain selectable, with selection and active indicators intact",()=>{
    const {mod,calls,button}=fixture(false,true,true);
    expect(button.props).toMatchObject({role:"button",tabIndex:0,"aria-pressed":true,className:"list-item selected"});
    expect(button.props.children.props.children).toBe("✔ Authored mod (UNSUPPORTED)");
    expect(key(button,"Enter")).toBe(1);
    expect(calls).toEqual([[mod,undefined]]);
});
test("single pointer selection and existing pointer double-click keep their distinct original actions",()=>{
    const {mod,calls,button}=fixture();
    button.props.onClick({});
    button.props.onDoubleClick({});
    expect(calls).toEqual([[mod,undefined],[mod,true]]);
});
