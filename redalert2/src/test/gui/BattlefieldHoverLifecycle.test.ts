import { expect, test } from "bun:test";
import { MapHoverHandler } from "@/gui/screen/game/worldInteraction/MapHoverHandler";
import { EventDispatcher } from "@/util/event";

function fixture(){
 const frame=new EventDispatcher(),events:any[]=[],highlights:any[]=[];
 const a={rx:2,ry:3},b={rx:3,ry:3};let tile:any=a,entity:any;
 const make=(id:number,t:any)=>({gameObject:{id,tile:t,isTechno:()=>true,isOverlay:()=>false,isBuilding:()=>false,art:{}},
   selectionModel:{setHover:(v:boolean)=>highlights.push([id,v])}});
 const ea=make(1,a),eb=make(2,b);entity=ea;
 const picker={getEntityAtScreenPoint:()=>entity?{renderable:entity,point:{x:0,z:0}}:undefined};
 const tilePicker={getTileAtScreenPoint:()=>tile,intersectTilesByScreenPos:()=>[]};
 const map={tiles:{getByMapCoords:()=>undefined},tileOccupation:{getBridgeOnTile:()=>undefined}};
 const hover=new MapHoverHandler(picker,tilePicker,map,undefined,{onFrame:frame});
 hover.onHoverChange.subscribe((h:any)=>events.push(h?{id:h.gameObject?.id??null,tile:[h.tile.rx,h.tile.ry]}:null));
 return {hover,events,highlights,frame:(t:number)=>frame.dispatch(undefined,t),showA(){tile=a;entity=ea;},
   showB(){tile=b;entity=eb;},clear(){tile=undefined;entity=undefined;},groundOnly(){tile=a;entity=undefined;}};
}
const point={x:25,y:36};

test("first synchronous battlefield pick attaches idle refresh and tracks a different real renderable under stationary pointer",()=>{
 const f=fixture();try{
  f.hover.update(point,true);expect(f.events).toEqual([{id:1,tile:[2,3]}]);expect(f.highlights).toEqual([[1,true]]);
  f.frame(20);f.showB();f.frame(100);expect(f.events).toHaveLength(1);
  f.frame(240);expect(f.events).toEqual([{id:1,tile:[2,3]},{id:2,tile:[3,3]}]);
  expect(f.highlights).toEqual([[1,true],[1,false],[2,true]]);
  expect(f.hover.getCurrentHover().gameObject.id).toBe(2);
 }finally{f.hover.dispose();}
});

test("losing the last map cell emits one explicit clear and a stationary new ground tile is recognized",()=>{
 const f=fixture();try{
  f.hover.update(point);f.frame(20);f.clear();f.frame(240);f.frame(460);
  expect(f.events).toEqual([{id:1,tile:[2,3]},null]);expect(f.hover.getCurrentHover()).toBeUndefined();
  expect(f.highlights).toEqual([[1,true],[1,false]]);
  f.groundOnly();f.frame(680);expect(f.events).toEqual([{id:1,tile:[2,3]},null,{id:null,tile:[2,3]}]);
 }finally{f.hover.dispose();}
});

test("finished drag hover does not update until the next genuine pick; immediate reentry restores idle lifecycle",()=>{
 const f=fixture();try{
  f.hover.update(point,true);f.frame(20);f.hover.finish();f.showB();f.frame(240);
  expect(f.events).toEqual([{id:1,tile:[2,3]}]);expect(f.highlights).toEqual([[1,true],[1,false]]);
  expect(f.hover.getCurrentHover()).toBeUndefined();
  f.hover.update(point,true);expect(f.events.at(-1)).toEqual({id:2,tile:[3,3]});
  f.frame(260);f.clear();f.frame(480);expect(f.events.at(-1)).toBeNull();
 }finally{f.hover.dispose();}
});


test("explicit synchronous-only geometry probe without a renderer still performs and clears its one pick",()=>{
 const tile={rx:2,ry:3},handler=new MapHoverHandler({getEntityAtScreenPoint:()=>undefined},
  {getTileAtScreenPoint:()=>tile,intersectTilesByScreenPos:()=>[]},
  {tiles:{getByMapCoords:()=>undefined},tileOccupation:{getBridgeOnTile:()=>undefined}},undefined,undefined);
 try{handler.update(point,true);expect(handler.getCurrentHover().tile).toBe(tile);}
 finally{handler.dispose();}
 expect(handler.getCurrentHover()).toBeUndefined();
});
