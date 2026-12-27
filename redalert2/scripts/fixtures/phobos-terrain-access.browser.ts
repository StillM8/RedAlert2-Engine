import {terrainAccessBattle,type TerrainAccessConfig} from "../../src/test/helpers/PhobosTerrainAccess";
import {Replay} from "../../src/network/gamestate/Replay";
type Battle=ReturnType<typeof terrainAccessBattle>;
let battle:Battle|undefined,cfg:TerrainAccessConfig={},worlds=0;
const saves=new Map<string,{data:Uint8Array;cfg:TerrainAccessConfig}>();
const live=()=>{if(!battle)throw Error("No authored world mounted");return battle;};
const close=()=>{battle?.dispose();battle=undefined;};
const mount=(config:TerrainAccessConfig={},replay?:Replay)=>{close();cfg=config;battle=terrainAccessBattle(cfg,replay);worlds++;
    if(replay)battle.step(replay.finishedTick);else battle.step(5);return battle.read();};
const button=(name:string,fn:()=>void)=>{const el=document.createElement("button");el.textContent=name;el.addEventListener("click",fn);document.body.append(el);};
button("Click scenery",()=>{if(!live().click())throw Error("Ordinary authored click unhandled");});
button("Force fire scenery",()=>{if(!live().click(true))throw Error("Forced authored click unhandled");});
button("Move onto scenery",()=>live().moveOnto());
button("Return",()=>live().moveAway());
button("Buy station",()=>live().buy());
button("Place station",()=>live().place());
button("Place clear station",()=>live().place(21,21));
button("Place outside station",()=>live().place(30,28));
button("Place blocked rock",()=>live().place(26,24));
button("Move to second scenery",()=>live().moveTo(24,24));
Object.assign(window,{
    mountTerrainAccess:mount,
    closeTerrainAccess:close,
    terrainAccessRead:()=>live().read(),
    terrainAccessCursor:(force=false)=>live().cursor(force),
    terrainAccessSpeed:()=>live().speed(),
    terrainAccessPreview:(x=22,y=22,paid=true)=>live().preview(x,y,paid),
    terrainAccessShrouded:()=>live().shrouded(),
    terrainAccessStep:(n:number)=>{live().step(n);return live().read();},
    terrainAccessPath:(n:number)=>{const cells:number[][]=[];for(let t=0;t<n;t++){live().step();const p=[live().actor.tile.rx,live().actor.tile.ry];if(JSON.stringify(p)!==JSON.stringify(cells.at(-1)))cells.push(p);}return {cells,end:live().read()};},
    terrainAccessTrace:(n:number)=>{const hashes:number[]=[];for(let i=0;i<n;i++){live().step();hashes.push(live().game.getHash());}return hashes;},
    terrainAccessState:()=>live().state(),
    terrainAccessSave:(name:string)=>{saves.set(name,{data:live().snap(),cfg:{...cfg}});},
    terrainAccessLoad:(name:string)=>{const saved=saves.get(name);if(!saved)throw Error("Missing local authored save");const r=new Replay();r.unserialize(saved.data);return mount(saved.cfg,r);},
    terrainAccessWorlds:()=>worlds,
});
