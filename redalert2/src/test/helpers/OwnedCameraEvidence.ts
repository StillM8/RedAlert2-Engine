/** Read-only test evidence. Never clamp an off-screen point into a clickable
 * viewport position: a valid-looking mouse coordinate is not a camera proof. */
export function projectUnclampedNdc(ndc:{x:number;y:number;z:number},viewport:{x:number;y:number;width:number;height:number},margin=12) {
    if(![ndc.x,ndc.y,ndc.z,viewport.x,viewport.y,viewport.width,viewport.height,margin].every(Number.isFinite)||
        viewport.width<=2*margin||viewport.height<=2*margin||margin<0)return undefined;
    const x=viewport.x+(ndc.x+1)*viewport.width/2,y=viewport.y+(1-ndc.y)*viewport.height/2;
    return {x,y,z:ndc.z,inside:ndc.z>=-1&&ndc.z<=1&&x>=viewport.x+margin&&x<=viewport.x+viewport.width-margin&&
        y>=viewport.y+margin&&y<=viewport.y+viewport.height-margin,
        centerOffset:{x:x-(viewport.x+viewport.width/2),y:y-(viewport.y+viewport.height/2)}};
}

/** Use the configured keyboard binding, not a debug command dispatch or
 * invented default key. Translate only ordinary representable DOM keys. */
export function playwrightChordForBinding(binding:{keyCode:number;ctrlKey?:boolean;shiftKey?:boolean;altKey?:boolean;metaKey?:boolean}) {
    const c=binding.keyCode;
    let key:string|undefined;
    if(c>=65&&c<=90)key=`Key${String.fromCharCode(c)}`;
    else if(c>=48&&c<=57)key=`Digit${c-48}`;
    else if(c>=96&&c<=105)key=`Numpad${c-96}`;
    else if(c>=112&&c<=123)key=`F${c-111}`;
    else key=({8:"Backspace",9:"Tab",13:"Enter",27:"Escape",32:"Space",33:"PageUp",34:"PageDown",35:"End",36:"Home",
        37:"ArrowLeft",38:"ArrowUp",39:"ArrowRight",40:"ArrowDown",45:"Insert",46:"Delete",186:"Semicolon",187:"Equal",188:"Comma",
        189:"Minus",190:"Period",191:"Slash",192:"Backquote",219:"BracketLeft",220:"Backslash",221:"BracketRight",222:"Quote"} as Record<number,string>)[c];
    if(!key)return undefined;
    return [binding.ctrlKey&&"Control",binding.shiftKey&&"Shift",binding.altKey&&"Alt",binding.metaKey&&"Meta",key].filter(Boolean).join("+");
}
