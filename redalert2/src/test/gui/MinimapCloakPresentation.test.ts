import {expect,test} from "bun:test";
import * as THREE from "three";
import {MinimapModel} from "@/engine/renderable/entity/map/MinimapModel";
import {ShroudFlag,ShroudType} from "@/game/map/MapShroud";

const local={color:{asHex:()=>0x00ff00}};
const opponent={color:{asHex:()=>0xff0000}};
const tile={rx:1,ry:1};const ground=0x667788;
const unit=(owner:any,cloak:boolean,aircraft=false,name="UNIT")=>({
    name,owner,rules:{wall:false},radarInvisible:false,isTechno:()=>true,isOverlay:()=>false,isTerrain:()=>false,isBuilding:()=>false,
    isAircraft:()=>aircraft,isInfantry:()=>false,isVehicle:()=>!aircraft,cloakableTrait:{isCloaked:()=>cloak}
});
function color(objects:any[],viewer:any=local,darken=false,unexplored=false){
    const m=new MinimapModel({getMapSize:()=>({width:3,height:3}),getAll:()=>[tile],getTileRadarColor:()=>new THREE.Color(ground)},
        {getObjectsOnTile:()=>objects},{getShroudType:()=>unexplored?ShroudType.Unexplored:ShroudType.Explored,
            isFlagged:(_tile:any,flag:ShroudFlag)=>flag===ShroudFlag.Darken&&darken} as any,viewer,
        {haveSharedIntel:(a:any,b:any)=>a===b},{paradropPlane:"DROP"});
    m.computeAllColors();return m.getTileColor(tile);
}
const hex=(value:number)=>"#"+new THREE.Color(value).getHexString();

test("concealed hostile high-priority unit cannot erase a visible friendly occupant regardless of iteration order",()=>{
    const friendly=unit(local,false),hostile=unit(opponent,true,true);
    expect(color([friendly,hostile])).toBe(hex(0x00ff00));
    expect(color([hostile,friendly])).toBe(hex(0x00ff00));
    expect(color([friendly,unit(opponent,false,true)])).toBe(hex(0xff0000));
});

test("concealed hostile radar object does not mark explored dark ground or reveal unexplored terrain",()=>{
    const cloak=unit(opponent,true,true);
    expect(color([cloak])).toBe(color([]));
    expect(color([cloak],local,true)).toBe(color([],local,true));
    expect(color([unit(opponent,true,true,"DROP")],local,false,true)).toBe("#000000");
    expect(color([unit(opponent,false,true,"DROP")],local,false,true)).toBe(hex(0xff0000));
});

test("local/shared-intel and observer controls preserve cloaked owner color",()=>{
    expect(color([unit(local,true)])).toBe(hex(0x00ff00));
    expect(color([unit(opponent,true)],null)).toBe(hex(0xff0000));
    expect(color([unit(opponent,false)])).toBe(hex(0xff0000));
});

test("stock wall/rubble and visible disguise presentation retain prior priority rules",()=>{
    const wall={...unit(opponent,true,false,"GASAND"),rules:{wall:true}};
    expect(color([wall])).toBe(color([{...wall,cloakableTrait:{isCloaked:()=>false}}]));
    const rubble={...unit(opponent,true),isBuilding:()=>true,isDestroyed:true,rules:{wall:false,leaveRubble:true}};
    expect(color([rubble])).toBe("#000000");
    const disguise={...unit(opponent,false),disguiseTrait:{getDisguise:()=>({owner:local})}};
    expect(color([disguise])).toBe(hex(0x00ff00));
});
