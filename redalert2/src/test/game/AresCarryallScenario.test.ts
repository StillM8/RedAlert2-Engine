import { describe, expect, test } from "bun:test";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { PointerType } from "@/engine/type/PointerType";
import { DefaultActionHandler,ActionFilter } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { OrderType } from "@/game/order/OrderType";
import { OrderFactory } from "@/game/order/OrderFactory";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { carryallSkirmish as scenario } from "../helpers/AresCarryallSkirmish";

describe("authored Ares carryall real order/movement/hold",()=>{
    test("lift and release same vehicle/owner after real aircraft travel",()=>{
        const s=scenario();
        try {
            const cargoId=s.cargo.id, hp=s.cargo.healthTrait.health;
            const liftOrder=new OrderFactory(s.game,s.game.map).create(OrderType.Carryall).set(s.carrier,s.game.createTarget(s.cargo,s.cargo.tile));
            expect(liftOrder.isAllowed()).toBe(true);
            s.pickup(); s.until(()=>!!s.cargo.limboData);
            expect(s.cargo.limboData?.inTransport).toBe(true);
            expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
            expect(s.cargo.isSpawned).toBe(false);expect(s.game.world.hasObjectId(cargoId)).toBe(false);
            expect(s.blue.getOwnedObjects(true)).toContain(s.cargo);
            s.deliver(24,24);s.until(()=>s.cargo.isSpawned);
            expect(s.cargo.isSpawned).toBe(true);
            expect([s.cargo.tile.rx,s.cargo.tile.ry]).toEqual([24,24]);
            expect(s.carrier.carryallTrait.cargo).toBeUndefined();
            expect(s.cargo.id).toBe(cargoId);expect(s.cargo.owner).toBe(s.blue);expect(s.cargo.healthTrait.health).toBe(hp);
        } finally {s.close();}
    });
    test("normal hover and click route selects the carryall action for pickup and delivery",()=>{
        const s=scenario();
        try {
            const selection=s.game.getUnitSelection();
            const selector=new UnitSelectionHandler(undefined,undefined,s.blue,selection,undefined,2);
            selector.selectSingleUnit(s.carrier);
            const mouse=DefaultActionHandler.factory(undefined,selection,selector,s.blue,s.game.map,s.game,s.game.rules.audioVisual);
            const selected=selection.getSelectedUnits();
            const orders:number[]=[];
            mouse.onOrder.subscribe(({orderType,target})=>{
                orders.push(orderType);
                if(target.obj) s.api.orderUnits([s.carrier.id],orderType,target.obj.id);
                else s.api.orderUnits([s.carrier.id],orderType,target.tile.rx,target.tile.ry);
            });
            const hover={gameObject:s.cargo,tile:s.cargo.tile};
            mouse.update(hover,selected,false,{});
            expect(mouse.getPointerType(false)).toBe(PointerType.Move);
            expect(mouse.execute(hover,selected,ActionFilter.All,false,false,{})).toBe(true);
            s.until(()=>!!s.cargo.limboData);
            expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
            const destination={tile:s.game.map.tiles.getByMapCoords(24,24)};
            mouse.update(destination,selected,false,{});
            expect(mouse.getPointerType(false)).toBe(PointerType.Move);
            expect(mouse.execute(destination,selected,ActionFilter.All,false,false,{})).toBe(true);
            s.until(()=>s.cargo.isSpawned);
            expect(orders).toEqual([OrderType.Carryall,OrderType.Carryall]);
            expect([s.cargo.tile.rx,s.cargo.tile.ry]).toEqual([24,24]);
        } finally{s.close();}
    });
    test("a plain order to open water never lands the empty carrier or drops embarked cargo there",()=>{
        const s=scenario("","","Blue",["24,22"]);
        try {
            const water=s.game.map.tiles.getByMapCoords(24,22);
            expect(s.game.map.getTileZone(water)).toBe(ZoneType.Water);
            s.api.orderUnits([s.carrier.id],OrderType.Move,24,22);
            let landed=false;
            for(let i=0;i<350;i++) {
                s.step(); if(s.carrier.tile===water&&s.carrier.zone!==ZoneType.Air) landed=true;
            }
            expect(landed).toBe(false);
            s.pickup();s.until(()=>s.carrier.carryallTrait.cargo===s.cargo);
            expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
            s.deliver(24,22); for(let i=0;i<150;i++)s.step();
            expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
            s.deliver(24,24);s.until(()=>s.cargo.isSpawned);
            expect(s.cargo.isSpawned).toBe(true);expect([s.cargo.tile.rx,s.cargo.tile.ry]).toEqual([24,24]);
        } finally{s.close();}
    });
    test("targeted pickup lifts a naval vehicle; open water retains it and an unoccupiable dry landing loses both",()=>{
        const s=scenario("","","Blue",["22,22","24,22"],"SKIFF");
        try {
            expect(s.cargo.zone).toBe(ZoneType.Water);
            s.pickup();s.until(()=>s.carrier.carryallTrait.cargo===s.cargo);
            expect(s.cargo.limboData?.inTransport).toBe(true);
            s.deliver(24,22); for(let i=0;i<130;i++)s.step();
            expect(s.carrier.carryallTrait.cargo?.id).toBe(s.cargo.id);
            expect(s.cargo.isSpawned).toBe(false);
            const ids=[s.cargo.id,s.carrier.id];
            s.deliver(27,22); for(let i=0;i<90;i++)s.step();
            expect(s.carrier.carryallTrait.cargo).toBe(s.cargo); // occupied dry tile
            s.deliver(24,24);s.step();expect(s.carrier.isDestroyed).toBe(false);
            s.until(()=>s.carrier.isDestroyed||s.carrier.isDisposed);
            expect(s.cargo.isDestroyed||s.cargo.isDisposed).toBe(true);
            expect(s.carrier.isDestroyed||s.carrier.isDisposed).toBe(true);
            expect(ids.some(id=>s.game.world.hasObjectId(id))).toBe(false);
            expect(s.blue.getOwnedObjects(true).some(o=>ids.includes(o.id))).toBe(false);
        } finally{s.close();}
    });
    test("an explicitly disallowed naval vehicle is never put into the carryall",()=>{
        const s=scenario("","Carryall.Allowed=no","Blue",["22,22"],"SKIFF");
        try {
            s.pickup(); for(let i=0;i<160;i++)s.step();
            expect(s.cargo.isSpawned).toBe(true);expect(s.carrier.carryallTrait.cargo).toBeUndefined();
        } finally{s.close();}
    });
    test("cargo restriction is independent of infantry transport size gates",()=>{
        const cases:[string,string,boolean][]=[
            ["Carryall.SizeLimit=2","",false],
            ["Carryall.SizeLimit=3","",true],
            ["Carryall.SizeLimit=-1","",true],
            ["","Organic=yes",false],
            ["","NonVehicle=yes",false],
            ["","Organic=yes\nCarryall.Allowed=yes",true],
            ["","NonVehicle=yes\nCarryall.Allowed=yes",true],
            ["","Carryall.Allowed=no",false],
        ];
        for(const [a,b,allowed] of cases){
            const s=scenario(a,b);
            try {
                const order=new OrderFactory(s.game,s.game.map).create(OrderType.Carryall).set(s.carrier,s.game.createTarget(s.cargo,s.cargo.tile));
                expect(order.isAllowed()).toBe(allowed);
                s.pickup();s.until(()=>!!s.cargo.limboData,allowed?400:70);
                expect(!!s.cargo.limboData).toBe(allowed);
                if (!allowed) expect([s.carrier.tile.rx,s.carrier.tile.ry]).toEqual([19,22]);
            } finally{s.close();}
        }
    });
    test("a stock aircraft is not a carryall and a carryall may not steal enemy cargo",()=>{
        for(const [a,owner] of [["Carryall=no","Blue"],["","Amber"],["AirportBound=yes","Blue"]]){
            const s=scenario(a,"",owner);
            try{
                if(a) expect(s.carrier.carryallTrait).toBeUndefined();
                const order=new OrderFactory(s.game,s.game.map).create(OrderType.Carryall).set(s.carrier,s.game.createTarget(s.cargo,s.cargo.tile));
                expect(order.isAllowed()).toBe(false);
                s.pickup();for(let i=0;i<50;i++)s.step();
                expect(s.cargo.isSpawned).toBe(true);expect(s.cargo.limboData).toBeUndefined();
            } finally{s.close();}
        }
    });
    test("parasite veto and a changed cargo tile prevent lifting it remotely",()=>{
        const s=scenario();
        try {
            const order=new OrderFactory(s.game,s.game.map).create(OrderType.Carryall).set(s.carrier,s.game.createTarget(s.cargo,s.cargo.tile));
            const original=s.cargo.parasiteableTrait;
            s.cargo.parasiteableTrait={isInfested:()=>true};
            expect(order.isAllowed()).toBe(false);
            s.cargo.parasiteableTrait=original;
            s.pickup();s.step();
            const tile=s.game.map.tiles.getByMapCoords(24,23);
            const oldTile=s.cargo.tile;
            s.cargo.moveTrait.teleportUnitToTile(tile,undefined,oldTile,false,s.game);
            for(let i=0;i<400;i++)s.step();
            expect(s.cargo.isSpawned).toBe(true);
            expect(s.carrier.carryallTrait.cargo).toBeUndefined();
        } finally{s.close();}
    });
    test("blocked destination preserves the same held unit; a later clear tile works",()=>{
        const s=scenario();
        try{
            s.pickup();s.until(()=>!!s.cargo.limboData);
            s.deliver(27,22);for(let i=0;i<100;i++)s.step();
            expect(s.carrier.carryallTrait.cargo).toBe(s.cargo);
            expect(s.cargo.isSpawned).toBe(false);
            s.deliver(24,24);s.until(()=>s.cargo.isSpawned);
            expect([s.cargo.tile.rx,s.cargo.tile.ry]).toEqual([24,24]);
        } finally{s.close();}
    });
    test("fresh-world stable hold restores exactly, then releases cargo through player order",()=>{
        const a=scenario(),b=scenario();
        try{
            a.pickup();a.until(()=>!!a.cargo.limboData);
            for(let i=0;i<60;i++)a.step();
            expect(a.carrier.moveTrait.isIdle()).toBe(true);
            const snapshot=JSON.parse(JSON.stringify(captureWorldState(a.game)));
            restoreWorldState(b.game,snapshot,{strict:true,
                unspawnObject:o=>b.game.restoreUnspawnedObject(o),
                spawnObject:(o,t)=>b.game.restoreSpawnedObject(o,t)});

            expect(b.cargo.isSpawned).toBe(false);
            expect(b.carrier.carryallTrait.cargo).toBe(b.cargo);
            expect(b.carrier.carryallTrait.getHash()).toBe(a.carrier.carryallTrait.getHash());
            const same=b.carrier.carryallTrait.getHash();
            expect(()=>b.carrier.carryallTrait.restoreState({version:1,cargoId:999999}, {resolveObjectById:()=>undefined})).toThrow();
            expect(b.carrier.carryallTrait.getHash()).toBe(same);
            b.deliver(24,24);b.until(()=>b.cargo.isSpawned);
            expect([b.cargo.tile.rx,b.cargo.tile.ry]).toEqual([24,24]);
        }finally{a.close();b.close();}
    });
    test("destroying loaded aircraft cannot leave orphaned limbo cargo",()=>{
        const s=scenario();
        try{
            s.pickup();s.until(()=>!!s.cargo.limboData);
            s.game.destroyObject(s.carrier,undefined,true);
            expect(s.cargo.isDestroyed).toBe(true);
            expect(s.blue.getOwnedObjects(true)).not.toContain(s.cargo);
            expect(s.carrier.carryallTrait.cargo).toBeUndefined();
        }finally{s.close();}
    });
});
