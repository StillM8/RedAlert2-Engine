import type { Page } from "@playwright/test";
import { join } from "node:path";
import { playwrightChordForBinding } from "../src/test/helpers/OwnedCameraEvidence";
import { clickLogicalViewportPoint } from "./playtest-pointer";

// Test-only ordinary UI input: no setPan, forced shroud, debug selection,
// direct command dispatch, camera transform or synthetic game-state edit.
export async function prepareOwnedViewportPointer(page:Page) {
    const point=await page.evaluate(async()=>{
        const path="/src/gui/CanvasMetrics.ts",{canvasLogicalToClient}=await import(path);
        const d=(window as any).__ra2debug,canvas=d?.renderer?.getCanvas?.()??document.querySelector("canvas");
        if(!canvas)throw Error("No actual game canvas for neutral pointer position");
        const v=d?.worldScene?.viewport??{x:0,y:0,width:canvas.clientWidth||canvas.width,height:canvas.clientHeight||canvas.height};
        const viewportX=v.x+v.width/2,viewportY=v.y+v.height/2;
        return {...canvasLogicalToClient(canvas,viewportX,viewportY),viewportX,viewportY};
    });
    await movePhysicalPointer(page,point);
    return point;
}
async function movePhysicalPointer(page:Page,point:{x:number;y:number;viewportX:number;viewportY:number}) {
    // The normal browser pointer-unlock operation corresponds to Escape;
    // do not disable user lock mode or directly write virtual cursor state.
    await page.evaluate(()=>{if(document.pointerLockElement)document.exitPointerLock();});
    await page.waitForFunction(()=>!document.pointerLockElement,undefined,{timeout:5000,polling:50});
    await page.mouse.move(point.x>1?point.x-1:point.x+1,point.y);
    await page.mouse.move(point.x,point.y);
    const observed=await page.evaluate(()=>{
        const d=(window as any).__ra2debug,p=d?.gameScreen?.pointer?.getPosition?.();return p?{x:p.x,y:p.y}:undefined;
    });
    if(observed&&(Math.abs(observed.x-point.viewportX)>2||Math.abs(observed.y-point.viewportY)>2))
        throw Error("Neutral/hover physical pointer failed to reach its logical canvas coordinate: "+JSON.stringify({point,observed}));
}
async function keyCommand(page:Page,command:string) {
    const binding=await page.evaluate(command=>{
        const keys=(window as any).__ra2debug?.keyBinds,k=keys?.getHotKey(command);
        if(!k||keys.getCommandType(k)!==command)throw Error("Actual configured keyboard command is unavailable: "+command);
        return {keyCode:k.keyCode,ctrlKey:!!k.ctrlKey,shiftKey:!!k.shiftKey,altKey:!!k.altKey,metaKey:!!k.metaKey};
    },command);
    const chord=playwrightChordForBinding(binding);
    if(!chord)throw Error("Unsupported physical keyboard binding for "+command+": "+binding.keyCode);
    await page.keyboard.press(chord,{delay:45});
    return {command,chord};
}
async function viewSnapshot(page:Page,id:number,focus:"start"|"unit"|"building") {
    return page.evaluate(async({id,focus})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer,ws=d?.worldScene,o=g?.getObjectById(id);
        if(!g||!p||!o?.isSpawned||o.isDestroyed||o.owner!==p||!ws?.camera||!d?.worldInteraction)
            return {live:false,tick:g?.currentTick,id};
        const helperPath="/src/engine/util/MapPanningHelper.ts",projectionPath="/src/test/helpers/OwnedCameraEvidence.ts";
        const {MapPanningHelper}=await import(helperPath),{projectUnclampedNdc}=await import(projectionPath);
        const shroud=g.mapShroudTrait.getPlayerShroud(p),r=d.renderableManager.getRenderableByGameObject(o),root=r?.get3DObject?.();
        const visibleChain=(obj:any)=>{
            let current=obj,visible=true,attached=false;
            for(let depth=0;current&&depth<32;depth++,current=current.parent){
                if(current.visible===false)visible=false;
                if(current===ws.scene){attached=true;break;}
            }
            return {attached,visible};
        };
        const position=r?.getPosition?.()?.clone?.(),rootPosition=root?.getWorldPosition?.(root.position.clone());
        const project=(point:any)=>point&&projectUnclampedNdc(point.clone().project(ws.camera),ws.viewport,12);
        const sprite=r?.shpRenderable?.get3DObject?.(),spritePosition=sprite?.getWorldPosition?.(sprite.position.clone());
        const isKnight=o.name==="KNIGHT",image=isKnight?r?.imageFinder?.findByObjectArt(r.objectArt):undefined;
        const original=isKnight&&image&&r.shpRenderable?.builder?.shpFile===image&&sprite===r.mainObject&&!r.placeholder&&image.numImages>0
            ?{file:image.filename,frames:image.numImages,mesh:!!r.shpRenderable.getShapeMesh(),...visibleChain(sprite),projected:project(spritePosition)}:undefined;
        const start=g.map.getStartingLocation(p.startLocation),tile=focus==="start"?start:focus==="building"?(o.centerTile??o.tile):o.tile;
        if(!tile)throw Error("Cannot resolve actual ordinary focus tile");
        const raw=new MapPanningHelper(g.map).computeCameraPanFromTile(tile.rx??tile.x,tile.ry??tile.y);
        const limits=ws.cameraPan.getPanLimits(),pan=ws.cameraPan.getPan(),free=!!d.runtimeVars?.freeCamera?.value;
        const expected=free?raw:{x:Math.max(limits.x,Math.min(limits.x+limits.width,raw.x)),y:Math.max(limits.y,Math.min(limits.y+limits.height,raw.y))};
        const pointer=d.gameScreen.pointer.getPosition(),hover=d.worldInteraction.getCurrentHover?.();
        return {live:true,id:o.id,name:o.name,tick:g.currentTick,position:[o.tile.rx,o.tile.ry],start:[start?.x,start?.y],
            viewport:{...ws.viewport},zoom:ws.cameraZoom.getZoom(),pan,appliedPan:ws.lastCameraPan,limits,expected,
            appliedPanMatches:!!ws.lastCameraPan&&Math.abs(ws.lastCameraPan.x-pan.x)<=1&&Math.abs(ws.lastCameraPan.y-pan.y)<=1&&ws.lastCameraZoom===ws.cameraZoom.getZoom(),
            panMatches:Math.abs(expected.x-pan.x)<=1&&Math.abs(expected.y-pan.y)<=1,
            freeCamera:free,shrouded:shroud.isShrouded(o.tile,o.tileElevation??0),shroudType:shroud.getShroudTypeByTileCoords(o.tile.rx,o.tile.ry,o.tile.z+(o.tileElevation??0)),
            root:visibleChain(root),rawProjection:project(position),rootProjection:project(rootPosition),original,
            pointer:{x:pointer.x,y:pointer.y},edgeScrolling:d.worldInteraction.mapScrollHandler?.isScrolling?.(),
            arrowHeld:d.worldInteraction.arrowScrollHandler?.pressedKeys?.size,forcedScroll:!!d.worldInteraction.mapScrollHandler?.forceScrollDirection,
            pendingScrollCancel:!!d.worldInteraction.mapScrollHandler?.forceScrollCancelRequested,hoverId:hover?.gameObject?.id??null,
            selected:d.helpers.getSelectedUnitIds()};
    },{id,focus});
}
function insideLive(snapshot:any,named:boolean=false) {
    return snapshot.live&&!snapshot.freeCamera&&!snapshot.shrouded&&snapshot.appliedPanMatches&&snapshot.root?.attached&&snapshot.root?.visible&&
        snapshot.rawProjection?.inside&&snapshot.rootProjection?.inside&&(!named||
        (snapshot.name==="KNIGHT"&&snapshot.original?.file?.toLowerCase()==="knight.shp"&&snapshot.original?.mesh&&
            snapshot.original.attached&&snapshot.original.visible&&snapshot.original.projected?.inside));
}
async function waitView(page:Page,id:number,focus:"start"|"unit"|"building",predicate:(v:any)=>boolean,label:string,timeout=15000) {
    const end=Date.now()+timeout;let last:any;
    do {last=await viewSnapshot(page,id,focus);if(predicate(last))return last;await page.waitForTimeout(100);}while(Date.now()<end);
    console.error("Owned actual viewport diagnostic",JSON.stringify({label,last}));throw Error(label);
}
async function privateShot(page:Page,name:string) {
    if(process.env.PLAYTEST_PRIVATE_SHOTS)await page.screenshot({path:join(process.env.PLAYTEST_PRIVATE_SHOTS,name)});
}
export async function observeInitialOwnedViewport(page:Page,mcvId:number) {
    // Observe actual initial framing before issuing any focus command. The
    // prestart neutral physical pointer avoids the fixture's edge drift; if
    // the actual unaltered initial position is not framed, retain that result.
    const initial=await waitView(page,mcvId,"start",v=>v.live&&v.rawProjection&&v.appliedPanMatches,
        "Actual initial viewport did not expose a rendered MCV before any focus input");
    console.log("MO actual initial viewport before focus",JSON.stringify({framed:insideLive(initial),initial}));
    const prepared=await prepareOwnedViewportPointer(page);
    const command=await keyCommand(page,"CenterBase");
    const centered=await waitView(page,mcvId,"unit",v=>insideLive(v)&&v.panMatches&&!v.edgeScrolling,
        "Actual CenterBase key did not frame the real owned initial MCV");
    console.log("MO physical CenterBase initial MCV",JSON.stringify({prepared,command,centered,initialFramed:insideLive(initial)}));
    await privateShot(page,"mo-initial-mcv-camera.png");
    return {initialFramed:insideLive(initial),centerBasePass:true};
}
export async function verifyNamedOwnedViewport(page:Page,unitId:number,yardId:number) {
    const neutral=await prepareOwnedViewportPointer(page);
    const baseKey=await keyCommand(page,"CenterBase");
    const base=await waitView(page,yardId,"building",v=>insideLive(v)&&v.panMatches&&!v.edgeScrolling,
        "Actual CenterBase key did not frame the paid owned base");
    // This clean MCV-only match has one paid mobile. The ordinary NextObject
    // binding both selects it using UnitSelectionHandler and centers it.
    const nextKey=await keyCommand(page,"NextObject");
    const selected=await waitView(page,unitId,"unit",v=>insideLive(v,true)&&v.panMatches&&v.selected.length===1&&v.selected[0]===unitId,
        "Actual NextObject key did not select and frame the produced original Knightframe");
    // Prove CenterView really changes presentation, not merely that the unit
    // was already in frame. Move away using a real arrow-key scroll only.
    const {pan,limits}=selected;
    const key=pan.x+90<limits.x+limits.width?"ArrowRight":pan.x-90>limits.x?"ArrowLeft":
        pan.y+90<limits.y+limits.height?"ArrowDown":pan.y-90>limits.y?"ArrowUp":undefined;
    if(!key)throw Error("No ordinary available scroll direction for CenterView proof");
    await page.keyboard.down(key);await page.waitForTimeout(140);await page.keyboard.up(key);
    const away=await waitView(page,unitId,"unit",v=>v.live&&!v.arrowHeld&&!v.forcedScroll&&!v.pendingScrollCancel&&Math.hypot(v.pan.x-pan.x,v.pan.y-pan.y)>=20,
        "Ordinary arrow-key scroll did not move the selected-unit camera");
    const centerKey=await keyCommand(page,"CenterView");
    const focused=await waitView(page,unitId,"unit",v=>insideLive(v,true)&&v.panMatches&&!v.edgeScrolling&&v.selected.length===1&&v.selected[0]===unitId,
        "Actual CenterView key did not reframe the same selected original Knightframe");
    // The coordinate is independently projected and proven inside; the old
    // clamping debug helper is never used. Actual normal mouse move/hover and
    // click must pick this specific live unit, not empty shroud or a neighbor.
    const point=focused.rawProjection,offsets=[[0,0],[0,-8],[0,-15],[-8,-8],[8,-8],[0,8]];
    let picked:any;
    for(const [dx,dy] of offsets){
        const candidate=await page.evaluate(async({x,y})=>{
            const d=(window as any).__ra2debug,v=d.worldScene.viewport,canvas=d.renderer.getCanvas(),path="/src/gui/CanvasMetrics.ts";
            const {canvasLogicalToClient}=await import(path);if(x<v.x+12||x>v.x+v.width-12||y<v.y+12||y>v.y+v.height-12)return undefined;
            return {...canvasLogicalToClient(canvas,x,y),viewportX:x,viewportY:y};
        },{x:point.x+dx,y:point.y+dy});
        if(!candidate)continue;
        await movePhysicalPointer(page,candidate);
        try{const h=await page.waitForFunction(id=>(window as any).__ra2debug?.worldInteraction?.getCurrentHover?.()?.gameObject?.id===id,unitId,{timeout:1000,polling:50});await h.dispose();picked=candidate;break;}catch{}
    }
    if(!picked)throw Error("Actual in-frame Knightframe could not be picked by ordinary physical mouse hover");
    await clickLogicalViewportPoint(page,picked);
    const clicked=await waitView(page,unitId,"unit",v=>v.live&&v.selected.length===1&&v.selected[0]===unitId,
        "Actual physical click did not retain the same Knightframe selection");
    // Normal post-click pointer re-lock can move the virtual cursor. For a
    // stable showcase photograph, use only normal neutral mouse input and the
    // real configured focus key again, then independently recheck visibility.
    const shotPointer=await prepareOwnedViewportPointer(page),shotKey=await keyCommand(page,"CenterView");
    const final=await waitView(page,unitId,"unit",v=>insideLive(v,true)&&v.panMatches&&!v.edgeScrolling&&v.selected.length===1&&v.selected[0]===unitId,
        "Actual physical CenterView after mouse selection did not retain the same visible original Knightframe");
    console.log("PASS: MO actual normal camera/selection UI acceptance",JSON.stringify({neutral,baseKey,base,nextKey,selected,awayKey:key,away,
        centerKey,focused,physicalHover:{id:unitId,point:picked},clicked,shotPointer,shotKey,final}));
    await privateShot(page,"mo-knightframe-camera.png");
    return final;
}
