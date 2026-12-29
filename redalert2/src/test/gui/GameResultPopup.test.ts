import {expect,test} from "bun:test";
import {Engine} from "@/engine/Engine";
import {LazyResourceCollection} from "@/engine/LazyResourceCollection";
import {VirtualFileSystem} from "@/data/vfs/VirtualFileSystem";
import {MemArchive} from "@/data/vfs/MemArchive";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {ShpFile} from "@/data/ShpFile";
import {GameResultPopup,GameResultType} from "@/gui/screen/game/component/GameResultPopup";
import {authoredResultShp} from "@/test/helpers/AuthoredResultBanner";
import {paletteForIndex} from "@/test/helpers/AuthoredSkirmishBackdrop";

const customImage="authored-result.shp",customPalette="authored-result.pal";
const fallbackImage="grfxtxt.shp",fallbackPalette="grfxtxt.pal";
const types=[GameResultType.SpVictory,GameResultType.SpDefeat,GameResultType.MpVictory,GameResultType.MpDefeat];
const noop=()=>{};
function withArt(frameCount:number|undefined,includeCustomPalette:boolean,fn:()=>void){
    const beforeVfs=Engine.vfs,beforeImages=Engine.images;
    const vfs=new VirtualFileSystem(undefined,{info:noop,warn:noop,error:noop}),archive=new MemArchive();
    const addImage=(name:string,n:number)=>archive.addFile(VirtualFile.fromBytes(authoredResultShp(2,2,Array.from({length:n},(_,i)=>i+2)),name));
    const addPalette=(name:string)=>archive.addFile(VirtualFile.fromBytes(paletteForIndex(2,[12,34,56]),name));
    addImage(fallbackImage,4);addPalette(fallbackPalette);
    if(frameCount!==undefined)addImage(customImage,frameCount);
    if(includeCustomPalette)addPalette(customPalette);
    vfs.addArchive(archive,"authored-banner.mix");
    const images=new LazyResourceCollection(file=>new ShpFile(file));images.setVfs(vfs);
    Engine.vfs=vfs;Engine.images=images;
    try{fn();}finally{Engine.vfs=beforeVfs;Engine.images=beforeImages;}
}
function sprite(type:GameResultType,image=customImage,palette=customPalette){
    // Asset selection in the real popup component; the browser gate renders
    // the complete DOM/JSX/ShpBuilder surface and actual terminal lifecycle.
    const component:any=Object.assign(Object.create(GameResultPopup.prototype),{props:{viewport:{x:0,y:0,width:320,height:240},type,image,palette}});
    const element=component.defineChildren();
    return {type:element.type,image:element.props.image,palette:element.props.palette,frame:element.props.frame};
}
function expectPair(image:string,palette:string){
    for(const type of types)expect(sprite(type)).toEqual({type:"sprite",image,palette,frame:type});
}
test("four decoded result frames preserve the authored image/palette and each outcome frame",()=>{
    withArt(4,true,()=>expectPair(customImage,customPalette));
});
test("five frames retain the complete authored pair",()=>{
    withArt(5,true,()=>expectPair(customImage,customPalette));
});
test("one or three decoded frames cannot override a complete four-frame fallback pair",()=>{
    for(const count of [1,3])withArt(count,true,()=>expectPair(fallbackImage,fallbackPalette));
});
test("missing authored image or palette keeps the complete fallback pair for every result",()=>{
    withArt(undefined,true,()=>expectPair(fallbackImage,fallbackPalette));
    withArt(4,false,()=>expectPair(fallbackImage,fallbackPalette));
});
test("effective custom image or palette independently pairs with the complete default counterpart",()=>{
    withArt(4,true,()=>{
        for(const type of types){
            expect(sprite(type,customImage,fallbackPalette)).toEqual({type:"sprite",image:customImage,palette:fallbackPalette,frame:type});
            expect(sprite(type,fallbackImage,customPalette)).toEqual({type:"sprite",image:fallbackImage,palette:customPalette,frame:type});
        }
    });
});
