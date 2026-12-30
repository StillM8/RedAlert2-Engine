// Original authored game content: no installed art/audio or native binary.
// LH_Mouse #169, section 6 reciprocal true-conversion example independently
// authors UndeploysInto to link the two registered forms for Type Select.
import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {MapDigest} from "@/engine/MapDigest";
import {TerrainType} from "@/engine/type/TerrainType";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionType} from "@/game/action/ActionType";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {KeyboardHandler} from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import {KeyBinds} from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import {KeyCommandType} from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import {SelectByTypeCmd} from "@/gui/screen/game/worldInteraction/keyboard/command/SelectTypeByCmd";
import {LAN_CANONICAL_ORDER_HASH} from "@/game/gameopts/LanCanonicalHashPolicy";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";

type Variant="pair"|"omitted"|"one-way"|"mismatch"|"unregistered"|"building"|"no-conversion"|"group-as"|"unselectable";
type Profile="stock"|"ares"|"npatch"|"phobos"|"mixed";
const stamp=1798543331456;
const unique=(ids:number[])=>[...new Set(ids)];
function world(variant:Variant,profile:Profile,marked=false){
    const edition:NpatchEdition=profile==="npatch"||profile==="mixed"?"extended-169":"none";
    const phobos:PhobosEdition=profile==="phobos"||profile==="mixed"?"0.4.0.2":"none";
    const policy=profile==="stock"?"legacy":"ares-authored";
    if(marked&&(edition!=="none"||phobos!=="none"))throw Error("Only unselected marked LAN control");
    const fields=(target:string,link:string,flag=true)=>[
        "IsSimpleDeployer=yes",`TrueConversion=${flag?"yes":"no"}`,`UnloadingClass=${target}`,link?`UndeploysInto=${link}`:"",
    ].join("\n");
    const baseLink=variant==="omitted"?"":variant==="unregistered"?"GHOST":variant==="building"?"DEPOT":"FORM_B";
    const reverseLink=variant==="one-way"?"":"FORM_A";
    const vehicles:[string,string][]=[
        ["FORM_A",fields(variant==="mismatch"?"FORM_C":"FORM_B",baseLink,variant!=="no-conversion")+(variant==="group-as"?"\nGroupAs=ExplicitPairOverride":"")],
        ["FORM_B",fields("FORM_A",reverseLink)+(variant==="unselectable"?"\nSelectable=no":"")],
        // A genuine third registered vehicle, intentionally nonreciprocal.
        ["FORM_C",fields("FORM_B","FORM_B")],
        ["GROUPPEER",variant==="group-as"?"GroupAs=ExplicitPairOverride":""],
    ];
    const buildings=["FACTA","FACTB"];
    const cfg=rules.clone().mergeWith(new IniFile(`[VehicleTypes]
${vehicles.map(([name],i)=>`${i+1}=${name}`).join("\n")}
${vehicles.map(([name,extra])=>`[${name}]
Strength=100
Owner=Indigo,Ochre
Speed=6
Sight=12
ROT=12
MovementZone=Normal
SpeedType=Track
Selectable=yes
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
TechLevel=-1
${extra}`).join("\n")}
[BuildingTypes]
1=FACTA
2=FACTB
${buildings.map(name=>`[${name}]
Strength=200
Owner=Indigo,Ochre
Factory=UnitType
WeaponsFactory=yes
TechLevel=-1
Selectable=yes
Sight=8`).join("\n")}
[Clear]
Track=100%
Wheel=100%
`));
    const graphics=art.clone().mergeWith(new IniFile(vehicles.map(([n])=>`[${n}]\nVoxel=yes`).concat(buildings.map(n=>`[${n}]\nFoundation=1x1`)).join("\n")));
    const structures=[
        ["Blue","DEPOT",20,20],["Amber","DEPOT",30,26],
        ["Blue","FACTA",24,20],["Blue","FACTB",26,20],["Amber","FACTA",30,24],
    ];
    const units=[
        ["Blue","FORM_A",20,22],["Blue","FORM_A",22,22],["Blue","FORM_A",29,25],
        ["Blue","FORM_B",21,23],["Blue","FORM_B",23,23],["Blue","FORM_B",29,26],
        ["Blue","FORM_C",24,23],["Blue","FORM_C",26,23],["Blue","GROUPPEER",25,24],
        ["Amber","FORM_A",30,25],["Amber","FORM_B",31,26],
    ];
    const text=`[Basic]
Name=Authored reciprocal selection
MultiplayerOnly=yes
NewINIFormat=4
GameMode=standard
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26030
[Structures]
${structures.map(([h,n,x,y],i)=>`${i}=${h},${n},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
[Units]
${units.map(([h,n,x,y],i)=>`${i}=${h},${n},256,${x},${y},0,Guard,None,0,0,0,0,0,0`).join("\n")}
`;
    const file=VirtualFile.fromBytes(new TextEncoder().encode(text),"authored-f01-reciprocal.map");
    const map=new MapFile().fromString(text);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored selection,fixture.ini,standard,yes"),()=>cfg);
    const opts={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        mapName:file.filename,mapDigest:MapDigest.compute(file),mapSizeBytes:file.getSize(),
        humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[],
        ...(marked?{lanCanonicalOrderHash:LAN_CANONICAL_ORDER_HASH,lanSeedMillis:stamp}:{})};
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],
        "authored-f01-reciprocal",marked?stamp:1,opts as any,modes,!marked,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,policy,edition,phobos);
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name,game.getLanOrderActionContext("match"));
    const context=factory.getRegisteredOrderActionContext()!;
    expect(game.rules.npatchEdition).toBe(edition);expect(game.rules.phobosEdition).toBe(phobos);
    if(marked){
        expect(game.getLanOrderActionContext("match")).toBe(context);
        expect(Number.isSafeInteger(game.getLanOrderSelectionHash())).toBe(true);
    }else expect(game.getLanOrderActionContext("match")).toBeUndefined();
    const turns=marked?undefined:new SoloPlayTurnManager(game,local,queue);turns?.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    const own=(name:string)=>local.getOwnedObjects().filter(o=>o.name===name&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed);
    const live=()=>game.world.getAllObjects().filter(o=>o.isSpawned&&!o.isDestroyed&&!o.isDisposed);
    const screen=()=>live().filter(o=>o.tile.rx<28);
    const selector=new UnitSelectionHandler({viewport:{x:0,y:0,width:100,height:100}},undefined,local,game.getUnitSelection(),
        {getEntitiesAtScreenBox:()=>screen().map(gameObject=>({gameObject}))},2,edition,game);
    const binds=new KeyBinds(undefined,"",new IniFile("[Hotkey]")).loadHotKeys(new IniFile("[Hotkey]\nTypeSelect=84"));
    const keys=new KeyboardHandler(binds,false),cmd=new SelectByTypeCmd(selector);cmd.init();keys.registerCommand(KeyCommandType.TypeSelect,cmd);
    const ids=()=>selector.getSelectedUnits().map(o=>o.id);
    const updates:any[]=[],sent:any[]=[],morphs:any[]=[];
    game.events.subscribe(EventType.ObjectMorph,(e:any)=>morphs.push({tick:game.currentTick,from:e.from.id,to:e.to.id,name:e.to.name}));
    // Same real SelectUnits action constructor/input queue as CombatantUi.
    // Only the unrelated fullscreen HUD and keyboard event adapter are test
    // ports; selection, the keyboard command and action codec are production.
    const onSelection=()=>{
        const action=factory.create(ActionType.SelectUnits);action.player=local;action.unitIds=ids();queue.push(action);
    };
    const onUpdate=(e:any)=>updates.push({query:e.queryType,ids:e.selection.map((o:any)=>o.id)});
    selector.onUserSelectionChange.subscribe(onSelection);
    selector.onUserSelectionUpdate.subscribe(onUpdate);
    const canonical=()=>context.getCanonicalSelectionState(game.getAllPlayers());
    const canonicalLocal=()=>canonical()[local.playerListIndex][1];
    const step=()=>{
        if(!turns)throw Error("Marked control does not use a solo turn");
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    };
    const flush=()=>{
        const rows=queue.peekAll().map(a=>({type:(a as any).actionType,data:Array.from(a.serialize())}));
        if(marked){
            // No marked LAN transport claim. Actual serialized SelectUnits
            // bytes are independently decoded and admitted by the real
            // marked game's match context; no context fields assigned.
            for(const action of queue.dequeueAll()){
                expect((action as any).actionType).toBe(ActionType.SelectUnits);
                const decoded=factory.create(ActionType.SelectUnits),data=action.serialize();
                decoded.player=local;decoded.unserialize(data);
                expect(Array.from(decoded.serialize())).toEqual(Array.from(data));decoded.process();
            }
        }else step();
        sent.push(...rows);
        expect(canonicalLocal()).toEqual(ids());
        return rows;
    };
    const projection=()=>JSON.stringify({tick:game.currentTick,rng:game.prng.getHash(),
        objects:live().map(o=>[o.id,o.getHash()]),players:game.getAllPlayers().map(p=>p.getHash())});
    const press=()=>{
        const before=projection(),contextBefore=canonical(),lanBefore=game.getLanOrderSelectionHash();
        const e={key:"t",keyCode:84,repeat:false,altKey:false,ctrlKey:false,shiftKey:false,metaKey:false,preventDefault(){},stopPropagation(){}} as KeyboardEvent;
        keys.handleKeyDown(e);keys.handleKeyUp(e);
        expect(projection()).toBe(before);
        expect(canonical()).toEqual(contextBefore);
        if(marked)expect(game.getLanOrderSelectionHash()).toBe(lanBefore);
        const actual=ids(),events=flush();
        return {actual,events,canonical:canonical(),canonicalHash:game.getLanOrderSelectionHash()??null};
    };
    const expected=(seed:any,names:string[])=>{
        const allowed=(o:any)=>o.owner===local&&o.rules.selectable&&names.includes(o.name);
        const first=unique([seed.id,...screen().filter(allowed).map(o=>o.id)]);
        const second=unique([...first,...local.getOwnedObjects().filter(allowed).map(o=>o.id)]);
        return {first,second};
    };
    const query=(seed:any,names:string[])=>{
        selector.deselectAll();selector.selectSingleUnit(seed);
        expect(ids()).toEqual([seed.id]);flush();
        const want=expected(seed,names),start=updates.length;
        const first=press(),second=press(),queries=updates.slice(start);
        console.log("F01_TYPE_SELECT "+JSON.stringify({variant,profile,marked,seed:{id:seed.id,name:seed.name},want,first,second,queries}));
        expect(first.actual).toEqual(want.first);expect(second.actual).toEqual(want.second);
        expect(queries.map(q=>q.query)).toEqual([1,2]);
        expect(queries.map(q=>q.ids)).toEqual([want.first,want.second]);
        expect(ids().every(id=>game.world.getObjectById(id).owner===local)).toBe(true);
        return {first,second};
    };
    if(!marked)for(let i=0;i<5;i++)step();
    return {game,local,selector,ids,own,query,morphs,api,step,flush,canonical,sent,
        close(){selector.onUserSelectionChange.unsubscribe(onSelection);selector.onUserSelectionUpdate.unsubscribe(onUpdate);
            cmd.dispose();keys.dispose();selector.dispose();turns?.dispose();game.dispose();}};
}
for(const seedName of ["FORM_A","FORM_B"])test(`F01 desired reciprocal #169 T selects both actual forms in order from ${seedName}`,()=>{
    const f=world("pair","npatch");
    try{
        const seed=f.own(seedName)[0],a=f.game.rules.getObject("FORM_A",ObjectType.Vehicle),b=f.game.rules.getObject("FORM_B",ObjectType.Vehicle);
        expect([a.undeploysInto,b.undeploysInto,a.unloadingClass,b.unloadingClass]).toEqual(["FORM_B","FORM_A","FORM_B","FORM_A"]);
        expect(f.own("FORM_A")).toHaveLength(3);expect(f.own("FORM_B")).toHaveLength(3);
        expect(f.own("FORM_C")).toHaveLength(2);
        f.query(seed,["FORM_A","FORM_B"]);
        f.query(f.own("FORM_C")[0],["FORM_C"]);
    }finally{f.close();}
});
test("F01 desired Type Select after an actual reciprocal form replacement",()=>{
    const f=world("pair","npatch");
    try{
        const a=f.own("FORM_A")[0],expectedCell=[a.tile.rx,a.tile.ry],bank=f.local.credits;
        f.selector.selectSingleUnit(a);f.flush();
        f.api.orderUnits([a.id],OrderType.DeploySelected);
        for(let i=0;i<60&&!f.morphs.length;i++)f.step();
        expect(f.morphs).toHaveLength(1);expect(f.morphs[0].from).toBe(a.id);expect(f.morphs[0].name).toBe("FORM_B");
        const b=f.game.world.getObjectById(f.morphs[0].to);
        expect(b.owner).toBe(f.local);expect(b.isSpawned).toBe(true);expect([b.tile.rx,b.tile.ry]).toEqual(expectedCell);
        expect(f.local.credits).toBe(bank);expect(f.game.world.hasObjectId(a.id)).toBe(false);
        expect(f.ids()).toEqual([b.id]);
        f.query(b,["FORM_A","FORM_B"]);
    }finally{f.close();}
});
for(const variant of ["omitted","one-way","mismatch","unregistered","building","no-conversion","unselectable"] as const)test(`F01 held ${variant} exact data retains ordinary same-ID selection`,()=>{
    const f=world(variant,"npatch");
    try{
        f.query(f.own("FORM_A")[0],["FORM_A"]);
        if(variant!=="unselectable")f.query(f.own("FORM_B")[0],["FORM_B"]);
    }finally{f.close();}
});
for(const profile of ["stock","ares","phobos","mixed"] as const)test(`F01 ${profile} reciprocal data remains ordinary without selected-unmixed policy`,()=>{
    const f=world("pair",profile);
    try{f.query(f.own("FORM_A")[0],["FORM_A"]);f.query(f.own("FORM_B")[0],["FORM_B"]);}
    finally{f.close();}
});
for(const profile of ["ares","npatch"] as const)test(`F01 ${profile} explicit GroupAs takes priority over an implicit pair`,()=>{
    const f=world("group-as",profile);
    try{f.query(f.own("FORM_A")[0],["FORM_A","GROUPPEER"]);f.query(f.own("FORM_B")[0],["FORM_B"]);}
    finally{f.close();}
});
test("F01 preserves actual B78 factory grouping and nonreciprocal third-form selection",()=>{
    const f=world("pair","npatch");
    try{f.query(f.own("FACTA")[0],["FACTA","FACTB"]);f.query(f.own("FORM_C")[0],["FORM_C"]);}
    finally{f.close();}
});
test("F01 unselected marked LAN ordered selection identities retain exact same-type action bytes",()=>{
    const a=world("pair","stock",true),b=world("pair","stock",true);
    try{
        expect(a.game.getLanOrderSelectionHash()).toBe(b.game.getLanOrderSelectionHash());
        const left=a.query(a.own("FORM_A")[0],["FORM_A"]),right=b.query(b.own("FORM_A")[0],["FORM_A"]);
        expect(left).toEqual(right);expect(a.canonical()).toEqual(b.canonical());
        expect(a.sent).toEqual(b.sent);
        expect(a.game.getLanOrderSelectionHash()).toBe(b.game.getLanOrderSelectionHash());
        expect(a.game.getHash()).toBe(b.game.getHash());
    }finally{a.close();b.close();}
});
