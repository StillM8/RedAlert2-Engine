import { expect, test } from "bun:test";
import { PlacementMode } from "@/gui/screen/game/worldInteraction/PlacementMode";
import { EventDispatcher } from "@/util/event";

function fixture(){
 const a={name:"TOWER_A",primary:"GunA",hasRadialIndicator:false},b={name:"TOWER_B",primary:"GunB",hasRadialIndicator:false},plain={name:"PLAIN",hasRadialIndicator:false};
 const oldA={name:a.name,rules:a,tile:{rx:10,ry:10},primaryWeapon:{range:5},showWeaponRange:false};
 const oldB={name:b.name,rules:b,tile:{rx:17,ry:10},primaryWeapon:{range:4},showWeaponRange:false};
 const player={buildings:[oldA,oldB],color:{asHex:()=>0xabcdef},production:{isAvailableForProduction:()=>true}};
 const frame=new EventDispatcher(),placements:any[]=[],previews:any[]=[];
 const worker={getPlacementPreview(name:string,tile:any,opts:any){previews.push({name,tile,opts});return [{...tile,buildable:true}];},
    canPlaceAt:()=>true,normalizePlacementTile:(_name:string,tile:any)=>tile};
 const game={getConstructionWorker:()=>worker,map:{tiles:{}},art:{getObject:()=>({foundation:{width:1,height:1}})},
    rules:{npatchEdition:"none",getWeapon:(name:string)=>({range:name==="GunA"?5:4})}};
 const mode=PlacementMode.factory(game,player,{onFrame:frame},{camera:{},add(){},remove(){}},{play(){}}) as any;
 mode.onBuildingPlaceRequest.subscribe((v:any)=>placements.push(v));
 const model=mode.placementGridModel;
 return {a,b,plain,oldA,oldB,mode,model,placements,previews,at(tile:any,t:number){mode.hover(tile?{tile}:undefined,false);frame.dispatch(undefined,t);}};
}

test("no battlefield tile clears preview ring and every tracked existing weapon range until a real cell returns",()=>{
 const f=fixture();try{
  f.mode.setBuilding(f.a);f.mode.enter();const near={rx:12,ry:10};f.at(near,100);
  expect(f.oldA.showWeaponRange).toBe(true);expect(f.model.visible).toBe(true);expect(f.model.rangeIndicator).toMatchObject({radius:5});
  f.at(undefined,200);expect(f.model.visible).toBe(false);expect(f.model.rangeIndicator).toBeUndefined();expect(f.oldA.showWeaponRange).toBe(false);
  expect(f.mode.execute(undefined,false)).toBe(false);expect(f.placements).toEqual([]);
  f.at(near,300);expect(f.oldA.showWeaponRange).toBe(true);expect(f.model.rangeIndicator).toMatchObject({radius:5});
  expect(f.previews.map((x:any)=>x.opts)).toEqual([{paidPlacement:true},{paidPlacement:true}]);
 }finally{f.mode.dispose();}
 expect(f.oldA.showWeaponRange).toBe(false);
});

test("switching active Ready preview types retires former circles immediately and non-defense retains ordinary placement",()=>{
 const f=fixture();try{
  f.mode.setBuilding(f.a);f.mode.enter();f.at({rx:12,ry:10},100);expect(f.oldA.showWeaponRange).toBe(true);
  f.mode.setBuilding(f.b);expect(f.oldA.showWeaponRange).toBe(false);expect(f.model.rangeIndicator).toBeUndefined();
  f.at({rx:19,ry:10},200);expect(f.oldB.showWeaponRange).toBe(true);expect(f.model.rangeIndicator).toMatchObject({radius:4});expect(f.oldA.showWeaponRange).toBe(false);
  f.mode.setBuilding(f.plain);expect(f.oldB.showWeaponRange).toBe(false);expect(f.model.rangeIndicator).toBeUndefined();
  const t={rx:20,ry:10};f.at(t,300);expect(f.model.visible).toBe(true);expect(f.model.tiles).toEqual([{...t,buildable:true}]);expect(f.model.rangeIndicator).toBeUndefined();
  f.mode.execute({tile:t},false);expect(f.placements).toEqual([{rules:f.plain,tile:t}]);
  expect(f.oldA.showWeaponRange||f.oldB.showWeaponRange).toBe(false);expect(f.model.visible).toBe(false);
 }finally{f.mode.dispose();}
});
