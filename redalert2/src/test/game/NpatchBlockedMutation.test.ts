import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign} from "@/test/helpers/BranchingCampaign";

function mutation(edition:NpatchEdition="extended-169",resume?:Replay,blocked=true,crowded=false){
    const authored=new IniFile(`[BuildingTypes]
1=BLOCK
[InfantryTypes]
1=BRUTE
[BRUTE]
Strength=50
SpeedType=Foot
Speed=4
Sight=4
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[BLOCK]
Strength=200
Cost=200
Soylent=100
Owner=Indigo,Ochre
[DEPOT]
SuperWeapon=Morph
[SuperWeaponTypes]
1=Morph
[Morph]
Type=GeneticConverter
IsPowered=no
DisableableFromShell=no
RechargeTime=.001
SW.InitialReady=yes
SW.FireIntoShroud=yes
SW.Range=1,1`);
    const world=startBranchingCampaign(resume,undefined,1,text=>text
        .replace(/\[Structures\][\s\S]*?\[Infantry\]/,`[Structures]
0=Guard,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0
1=Lead,DEPOT,256,16,18,0,None,0,0,1,Guard,0,0,0,0,0
${blocked?"2=Lead,BLOCK,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]`)
        .replace(/\[Infantry\][\s\S]*?\[VariableNames\]/,`[Infantry]
0=Guard,MECHANIC,256,20,20,1,Guard,0,None,0,0,0,0
1=Guard,MECHANIC,256,20,21,1,Guard,0,None,0,0,0,0
2=Guard,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0
${crowded?[2,4,3].map((sub,i)=>`${3+i}=Lead,BRUTE,256,20,20,${sub},Guard,0,None,0,0,0,0`).join("\n"):""}
[VariableNames]`),{
        edition:"none",npatchEdition:edition,rulesOverlay:authored,artOverlay:new IniFile("[BRUTE]\n[BLOCK]\nFoundation=5x7")});
    const blocker=world.local.getOwnedObjects().find(o=>o.name==="BLOCK");
    const all=()=>world.game.world.getAllObjects();
    const victims=()=>all().filter(o=>o.name==="MECHANIC");
    const products=()=>world.local.getOwnedObjects(true).filter(o=>o.name==="BRUTE");
    const state=()=>({hash:world.game.getHash(),tick:world.game.currentTick,wallet:world.local.credits,
        victims:victims().map(o=>[o.id,o.tile.rx,o.tile.ry]),
        products:products().map(o=>[o.id,!!o.isSpawned,!!o.isDisposed,o.tile?.rx,o.tile?.ry]),
        worldProducts:all().filter(o=>o.name==="BRUTE").map(o=>o.id),
        shots:world.local.superWeaponsTrait.get("Morph")?.shotsFired,
    });
    const activate=(y:number)=>{world.actions.activateSuperWeapon("Morph",{rx:20,ry:y});world.step(2);};
    const unblock=()=>{
        if(!blocker)throw Error("Missing blocker");
        world.actions.sellBuilding(blocker.id);
        for(let i=0;i<200&&all().includes(blocker);i++)world.step();
        if(all().includes(blocker))throw Error("Blocker was not sold");
    };
    return {...world,blocker,victims,state,activate,unblock};
}

test("exact #169 blocked activations create no illegal products; a later clear activation creates one",()=>{
    const g=mutation();
    try{
        expect(g.blocker).toBeDefined();
        expect(g.victims()).toHaveLength(3);
        const funds=g.local.credits, nextId=g.game.nextObjectId.value;
        g.activate(20);
        expect(g.state()).toMatchObject({victims:[[g.victims()[0].id,20,21],[g.victims()[1].id,20,22]],products:[],worldProducts:[],shots:1,wallet:funds});
        expect(g.game.nextObjectId.value).toBe(nextId);
        g.activate(21);
        expect(g.state()).toMatchObject({products:[],worldProducts:[],shots:2,wallet:funds});
        expect(g.victims()).toHaveLength(1);
        expect(g.game.nextObjectId.value).toBe(nextId);
        g.unblock();
        const afterSale=g.local.credits;
        expect(afterSale-funds).toBe(100);
        g.activate(22);
        expect(g.victims()).toHaveLength(0);
        expect(g.state()).toMatchObject({shots:3,wallet:afterSale});
        expect(g.state().worldProducts).toHaveLength(1);
        expect(g.state().products).toHaveLength(1);
        g.activate(22); g.step(40);
        expect(g.state().worldProducts).toHaveLength(1);
    }finally{g.dispose();}
});

test("no placement blocking preserves ordinary actual conversion in both profiles",()=>{
    for(const edition of ["none","extended-169"] as const){
        const g=mutation(edition,undefined,false);
        try{g.activate(20);expect(g.state().worldProducts).toHaveLength(1);expect(g.victims()).toHaveLength(2);}finally{g.dispose();}
    }
});

test("unprofiled blocked fallback is retained as a compatibility control",()=>{
    const g=mutation("none");
    try{g.activate(20);expect(g.state().worldProducts).toHaveLength(1);expect(g.state().products[0].slice(3)).toEqual([20,20]);}
    finally{g.dispose();}
});

test("strict cold save after two blocked attempts keeps disposition and next id canonical",()=>{
    const live=mutation();
    let cold:ReturnType<typeof mutation>|undefined;
    try{
        // Two actual requests at the same pre-turn boundary spend only one charge.
        live.actions.activateSuperWeapon("Morph",{rx:20,ry:20});
        live.actions.activateSuperWeapon("Morph",{rx:20,ry:21});
        live.step(2);
        expect(live.victims()).toHaveLength(2);
        expect(live.state().shots).toBe(1);
        live.activate(21);
        const checkpoint=new Replay();checkpoint.unserialize(live.checkpoint());
        checkpoint.actionRecords=live.replay.actionRecords.slice();
        cold=mutation("extended-169",checkpoint);cold.step(checkpoint.finishedTick);
        expect(cold.state()).toEqual(live.state());
        const nextId=live.game.nextObjectId.value;
        expect(cold.game.nextObjectId.value).toBe(nextId);
        live.unblock();cold.unblock();
        expect(cold.state()).toEqual(live.state());
        live.activate(22);cold.activate(22);
        expect(cold.state()).toEqual(live.state());
        expect(live.state().worldProducts).toHaveLength(1);
        expect(live.state().products[0][0]).toBe(nextId);
        for(let i=0;i<30;i++){live.step();cold.step();expect(cold.state()).toEqual(live.state());}
    }finally{cold?.dispose();live.dispose();}
});

test("full infantry subcells reject the home cell and use a free neighboring tile",()=>{
    const g=mutation("extended-169",undefined,false,true);
    try{
        const originals=g.state().worldProducts;
        expect(originals).toHaveLength(3);
        g.activate(20);
        const added=g.state().products.filter(o=>!originals.includes(o[0]));
        expect(added).toHaveLength(1);
        expect(added[0].slice(3)).not.toEqual([20,20]);
        const product=g.game.world.getObjectById(added[0][0]);
        expect([2,4,3]).toContain(product.position.desiredSubCell);
        expect(g.victims()).toHaveLength(2);
    }finally{g.dispose();}
});
