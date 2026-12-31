// SPDX-License-Identifier: GPL-3.0-or-later
// Authored fixtures only: no actual native recording, process, socket or state equivalence.
import {expect,test,spyOn} from 'bun:test';
import {createHash} from 'node:crypto';
import {ActionType} from '@/game/action/ActionType';
import {BuildStatus} from '@/game/gameobject/BuildStatus';
import {QueueStatus,QueueType} from '@/game/player/production/ProductionQueue';
import {LanLockstepTurnManager} from '@/network/lan/LanLockstepTurnManager';
import {Serializer} from '@/network/gameopt/Serializer';
import {YURI1001_COMPRESSED_EVENTS_PIN} from '@/network/cncnet/CnCNetYuri1001CompressedEvents';
import {AuthoredYuri1001ProduceProjection,describeAuthoredProduceProjectContent,
    type ProjectProduceWitness,type RetailProduceOccurrence} from '@/network/cncnet/CnCNetYuri1001ProduceProjection';
import {encodeBoundProductionAction} from '@/network/cncnet/CnCNetNativeProductionPlan';
import {generated,launch,makeWorld,mapText} from '../helpers/CnCNetNativeProductionScenario';

const bytes=Uint8Array.of(
    0x1c,0x00,0x03,0x28,0,0,0,0x11,0x22,0x33,0x44,0x07,0x00,0x05,
    0x0e,0x07,0,0,0,0x2a,0,0,0,0,0,0,0);
const expected=[0,0,1,0,0,0,2,1,0];
// Exact authored fixture BuildupTime=0.03 minutes. The genuinely spawned
// DEPOT first becomes Ready at natural tick27; admit only after settling.
const projectTurn=32;
const paidReadyObservationTick=projectTurn+110;

const digest=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
type World=ReturnType<typeof makeWorld>;
// These are independent AUTHORED source-context labels and content manifests,
// not native file/recording evidence. Native heap/handle and frames below are
// deliberately unlike project IDs/ticks. The bytes don't encode extraction,
// dispatch, Execute or Begin/Start success; that separate authored receipt does.
const sourceContent={
    map:digest(generated()),
    rules:digest('Authored native-side fixture manifest: PLANT, BuildingType heap42, ordinary Power, price120; DEPOT yard'),
    setup:digest(launch),
};
const sourceContextId='authored-native-side-source-1';

async function fixture(w:World) {
    const game=w.game,blue=game.getPlayerByName('Blue'),yard=blue.getOwnedObjects().find((o:any)=>o.name==='DEPOT'&&o.tile.rx===20&&o.tile.ry===22);
    if(!yard) throw Error('Missing independently authored fixture construction yard');
    const queue=blue.production.getQueue(QueueType.Structures).captureState();
    const occurrence:RetailProduceOccurrence={
        basis:'authored-fixture',profile:{...YURI1001_COMPRESSED_EVENTS_PIN,protocol:2},
        directTwoHumanMatch:true,ordinaryUnpatchedContent:true,sourceContextId,sourceContent:{...sourceContent},
        roster:[{heap:3,name:'Blue'},{heap:2,name:'Amber'}],
        payload:{sha256:digest(bytes),dispatchOrdinal:19,connectionId:8,boundHeaderHouse:3,receiveFrame:32},
        extraction:{complete:true,returnedCount:2,uniqueOccurrenceId:'authored-recv19-event0',
            expanded:{code:14,house:3,originalFrame:40,rtti:7,heap:42,naval:0}},
        execution:{occurrenceId:'authored-recv19-event0',waitReturn:'RC_NORMAL',actualFrame:40,
            frameAfterRetime:40,unexecutedBefore:true,executeCalled:true,noOtherDueGameplayEvents:true},
        admission:{houseHeap:3,type:{rtti:7,heap:42,name:'PLANT',buildCat:'Power'},
            builder:{nativeHandle:901,ownerHeap:3,name:'DEPOT',cell:{x:20,y:22},onlyEligibleReadyCompletedYard:true},
            primaryBefore:'none',productionFlag:0,returnCode:'PROD_OK',factorySetSucceeded:true,startSucceeded:true,
            availableMoneyBefore:1000,post:{factoryObservationId:'authored-factory-5',pendingNativeHandle:4444,
                pendingTypeHeap:42,pendingOwnerHeap:3,unplaced:true,stage:0,balance:120,purchasePrice:120,queuedCount:0,active:true}}
    };
    const description=await describeAuthoredProduceProjectContent(game);
    const witness:ProjectProduceWitness={
        basis:'authored-fixture',sourceContextId,sourceContent:{...sourceContent},
        projectContent:description.projectContent,
        houses:[{heap:3,enginePlayer:1,name:'Blue'},{heap:2,enginePlayer:0,name:'Amber'}],
        connection:{id:8,nativeHouse:3},
        type:{nativeHeap:42,engineIndex:1,name:'PLANT'},
        builder:{nativeHandle:901,engineObjectId:yard.id,name:'DEPOT',cell:{x:20,y:22}},
        pre:{phase:'before-committed-turn-actions',projectPhaseId:'independently-chosen-project-phase',
            projectTick:game.currentTick,gameId:game.id,startTimestamp:game.startTimestamp,
            nextObjectId:game.nextObjectId.value,admissionSha256:description.admissionSha256,credits:blue.credits,
            quote:120,maxSize:queue.maxSize,maxItemQuantity:queue.maxItemQuantity,soleInputForTurn:true}
    };
    return {occurrence,witness};
}

async function run(mapped:boolean){
    const w=makeWorld(),g=w.game,s=new Serializer();
    const names=['Amber','Blue'];
    let local:Uint8Array|undefined,actions:any[][]=[],immediate:any;
    const records:unknown[]=[];
    const fake={
        submitLocalTurn(tick:number,b:Uint8Array){local=b;return String(tick)},
        tryConsumeTurn(tick:number){
            if(!local)throw Error('Missing input turn');
            const own=local;local=undefined;
            return {tick,controlPeerId:'Blue',dropPeerIds:[],batches:names.map((name,i)=>({
                peerId:name,actionData:i===1?own:s.serializePlayerActions(actions[i].map(a=>({id:a.actionType,params:a.serialize()})))}))};
        },
        getHumanAssignment(peer:string){return names.includes(peer)?{name:peer}:undefined}
    };
    const manager=new LanLockstepTurnManager(g,w.players[1],{dequeueAll:()=>actions[1]},w.f,fake as any,
        undefined,undefined,{recordActions(tick,processed){
            for(const a of processed)if(a.actionType===ActionType.UpdateQueue){
                records.push([tick,g.getPlayerNumber(a.player),a.actionType,[...a.serialize()]]);
                immediate={...w.observe(),selection:g.getUnitSelection().captureState(),
                    objectIds:g.getWorld().getAllObjects().map((o:any)=>o.id).sort((a:number,b:number)=>a-b)};
            }
        }});
    const trace=[w.observe()];
    try{
        // Project turns are ordinary project turns. No native-phase transplant,
        // credits injection, direct queue push, item creation or fake object ID.
        for(let i=0;i<projectTurn;i++){actions=[[],[]];expect(manager.doGameTurn(i)).toBe(true);trace.push(w.observe());}
        expect(g.currentTick).toBe(projectTurn);
        expect(w.players[1].getOwnedObjects().find((o:any)=>o.name==='DEPOT')?.buildStatus).toBe(BuildStatus.Ready);
        const before={...w.observe(),selection:g.getUnitSelection().captureState(),
            objectIds:g.getWorld().getAllObjects().map((o:any)=>o.id).sort((a:number,b:number)=>a-b)};
        expect(before.players[1].queue.status).toBe(QueueStatus.Idle);
        expect(before.players[1].credits).toBe(1000);
        if(mapped){
            const hashSpy=spyOn(g,'getHash'),triggerHashSpy=spyOn(g.triggers,'getHash'),
                triggerCaptureSpy=spyOn(g.triggers,'captureState'),normalizeSpy=spyOn(g.triggers as any,'normalizeInstance');
            let result:Awaited<ReturnType<AuthoredYuri1001ProduceProjection['project']>>;
            let occurrence:RetailProduceOccurrence,witness:ProjectProduceWitness;
            const p=new AuthoredYuri1001ProduceProjection(g);
            try{
                ({occurrence,witness}=await fixture(w));
                result=await p.project(occurrence,witness,bytes);
                expect(hashSpy).not.toHaveBeenCalled();expect(triggerHashSpy).not.toHaveBeenCalled();
                expect(triggerCaptureSpy).not.toHaveBeenCalled();expect(normalizeSpy).not.toHaveBeenCalled();
            }finally{hashSpy.mockRestore();triggerHashSpy.mockRestore();triggerCaptureSpy.mockRestore();normalizeSpy.mockRestore();}
            expect(result).toMatchObject({basis:'authored-fixture',kind:'offline-ordinary-project-structure-add',
                type:ActionType.UpdateQueue,player:1,nativeOccurrenceId:'authored-recv19-event0',
                nativeScheduledFrame:40,nativeExecuteFrame:40,projectTick:projectTurn,nativePendingObject:{nativeHandle:4444,
                    nativeTypeHeap:42,nativeOwnerHeap:3,factoryObservationId:'authored-factory-5'}});
            expect([...result.bytes]).toEqual(expected);
            expect(result.projectTick).not.toBe(result.nativeExecuteFrame);
            const {selection,objectIds,...state}=before;
            expect(w.observe()).toEqual(state);
            expect(g.getUnitSelection().captureState()).toEqual(selection);
            expect(g.getWorld().getAllObjects().map((o:any)=>o.id).sort((a:number,b:number)=>a-b)).toEqual(objectIds);
            await expect(p.project(occurrence,witness,bytes)).rejects.toThrow('single-use');
            // Actual ActionFactory plus the existing normal turn serializer/parser.
            actions=w.mappedActions(projectTurn,[{tick:projectTurn,enginePlayer:result.player,type:result.type,bytes:result.bytes}]);
        }else{
            // Independent ordinary public ActionsApi intent; helper invokes it
            // at the same later natural project tick, not via a projection or fabricated paid ticket.
            actions=w.independentActions(projectTurn,false,projectTurn);
        }
        expect(manager.doGameTurn(projectTurn)).toBe(true);trace.push(w.observe());
        expect(records).toEqual([[projectTurn,1,ActionType.UpdateQueue,expected]]);
        expect(immediate).toBeDefined();
        expect(immediate.players[1].queue.status).toBe(QueueStatus.Active);
        expect(immediate.players[1].queue.items).toEqual([{technoTypeName:'PLANT',quantity:1,
            creditsEach:120,creditsSpent:0,creditsSpentLeftover:0,progress:0}]);
        expect(immediate.players[1].credits).toBe(before.players[1].credits);
        expect(immediate.players[1].plants).toEqual([]);
        expect(immediate.nextId).toBe(before.nextId);
        expect(immediate.objectIds).toEqual(before.objectIds);
        expect(immediate.selection).toEqual(before.selection);
        expect(immediate.players[0]).toEqual(before.players[0]);
        for(let i=projectTurn+1;i<paidReadyObservationTick;i++){actions=[[],[]];expect(manager.doGameTurn(i)).toBe(true);trace.push(w.observe());}
        const ready=trace.at(-1)!;
        expect(ready.tick).toBe(paidReadyObservationTick);
        expect(ready.players[1].queue.status).toBe(QueueStatus.Ready);
        expect(ready.players[1].queue.items).toEqual([{technoTypeName:'PLANT',quantity:1,
            creditsEach:120,creditsSpent:120,creditsSpentLeftover:0,progress:1}]);
        expect(ready.players[1].credits).toBe(880);
        expect(ready.players[0].credits).toBe(1000);
        expect(ready.players[1].plants).toEqual([]);expect(ready.placements).toEqual([]);
        expect(ready.nextId).toBe(before.nextId);
        return {trace,records,immediate};
    }finally{g.dispose();}
}

test('authored retail projection -> ordinary actual local turn vs independent ActionsApi through paid unplaced Ready',async()=>{
    expect(await run(true)).toEqual(await run(false));
},20000);

test('actual preplaced construction yard at natural tick10 is still BuildUp and refuses without changing the project',async()=>{
    const w=makeWorld(),g=w.game;
    try{
        for(let i=0;i<10;i++)g.update();
        expect(g.currentTick).toBe(10);
        const yard=w.players[1].getOwnedObjects().find((o:any)=>o.name==='DEPOT');
        expect(yard?.buildStatus).toBe(BuildStatus.BuildUp);
        const {occurrence,witness}=await fixture(w);
        const read=()=>({world:w.observe(),selection:g.getUnitSelection().captureState(),
            objectIds:g.getWorld().getAllObjects().map((o:any)=>o.id).sort((a:number,b:number)=>a-b)});
        const before=read();
        await expect(new AuthoredYuri1001ProduceProjection(g).project(occurrence,witness,bytes))
            .rejects.toThrow('loaded live sole completed primary construction yard');
        expect(read()).toEqual(before);
    }finally{g.dispose();}
},20000);

test('existing YRRP Produce and Place retain independent literal bytes',()=>{
    const base={capturedFrame:5,scheduledFrame:5,nativeHouse:3,nativeRtti:7 as const,nativeHeap:42,
        name:'PLANT',engineIndex:1,enginePlayer:1,playerName:'Blue'};
    expect(encodeBoundProductionAction({...base,kind:'produce-structure'})).toEqual({
        capturedFrame:5,scheduledFrame:5,type:ActionType.UpdateQueue,player:1,bytes:Uint8Array.from(expected)});
    expect(encodeBoundProductionAction({...base,kind:'place-structure',cell:{x:19,y:22}})).toEqual({
        capturedFrame:5,scheduledFrame:5,type:ActionType.PlaceBuilding,player:1,bytes:Uint8Array.of(1,0,0,0,19,0,22,0)});
});

test('malformed, contradictory, unsupported and stale authored receipt refusals leave actual world unchanged',async()=>{
    const w=makeWorld(),g=w.game;
    try{
        for(let i=0;i<projectTurn;i++)g.update();
        const {occurrence,witness}=await fixture(w),before=w.observe();
        const rejects:[string,string,(n:any,p:any,b:Uint8Array)=>void][]=[
            ['native-authenticity label','authentic native evidence',(n,p)=>{n.basis=p.basis='independently-observed-native'}],
            ['missing project basis','authentic native evidence',(_n,p)=>{delete p.basis}],
            ['unsupported source pin','explicit pinned YR1.001 compressed queue profile',n=>{n.profile.executableMd5='unverified'}],
            ['unsupported protocol','explicit retail compressed protocol',n=>{n.profile.protocol=0}],
            ['not direct two human','source context or profile',n=>{n.directTwoHumanMatch=false}],
            ['patched content','source context or profile',n=>{n.ordinaryUnpatchedContent=false}],
            ['different source context','source context or profile',(_n,p)=>{p.sourceContextId='other'}],
            ['different source digest','source context or profile',(_n,p)=>{p.sourceContent.map='a'.repeat(64)}],
            ['payload digest mismatch','payload digest or loaded project content witness differs',n=>{n.payload.sha256='b'.repeat(64)}],
            ['unknown event','Unsupported compact YR1.001 event type',(n,_p,b)=>{b[14]=0xff;n.payload.sha256=digest(b)}],
            ['not Produce','require ordinary direct land BuildingType Produce',(n,_p,b)=>{b[14]=0x0f;n.payload.sha256=digest(b)}],
            ['not BuildingType','require ordinary direct land BuildingType Produce',(n,_p,b)=>{b[15]=16;n.payload.sha256=digest(b)}],
            ['naval','Unsupported YR1.001 ground-like specific production shape',(n,_p,b)=>{b[23]=1;n.payload.sha256=digest(b)}],
            ['header house mismatch','require ordinary direct land BuildingType Produce',n=>{n.payload.boundHeaderHouse=2}],
            ['connection not independently associated','independent type/house/builder binding',(_n,p)=>{p.connection.id=3}],
            ['connection bound to other house','independent type/house/builder binding',(_n,p)=>{p.connection.nativeHouse=2}],
            ['late receive','require ordinary direct land BuildingType Produce',n=>{n.payload.receiveFrame=41}],
            ['incomplete extraction','missing unique completed extraction/actual execution',n=>{n.extraction.complete=false}],
            ['sequence omits FRAMEINFO','missing unique completed extraction/actual execution',n=>{n.extraction.returnedCount=1}],
            ['expanded heap mismatch','missing unique completed extraction/actual execution',n=>{n.extraction.expanded.heap=43}],
            ['expanded frame mismatch','missing unique completed extraction/actual execution',n=>{n.extraction.expanded.originalFrame=39}],
            ['different DoList occurrence','missing unique completed extraction/actual execution',n=>{n.execution.occurrenceId='different'}],
            ['not normal Wait return','missing unique completed extraction/actual execution',n=>{n.execution.waitReturn='RC_ABORT'}],
            ['already executed','missing unique completed extraction/actual execution',n=>{n.execution.unexecutedBefore=false}],
            ['no Execute call','missing unique completed extraction/actual execution',n=>{n.execution.executeCalled=false}],
            ['other due event','missing unique completed extraction/actual execution',n=>{n.execution.noOtherDueGameplayEvents=false}],
            ['retimed event','missing unique completed extraction/actual execution',n=>{n.execution.frameAfterRetime=41;n.execution.actualFrame=41}],
            ['late execution','missing unique completed extraction/actual execution',n=>{n.execution.actualFrame=41}],
            ['different resolved house','native authored Begin/Set/Start',n=>{n.admission.houseHeap=2}],
            ['different native type','native authored Begin/Set/Start',n=>{n.admission.type.heap=41}],
            ['alternate native BuildCat','native authored Begin/Set/Start',n=>{n.admission.type.buildCat='Combat'}],
            ['other native yard owner','native authored Begin/Set/Start',n=>{n.admission.builder.ownerHeap=2}],
            ['no native builder witness','native authored Begin/Set/Start',n=>{n.admission.builder.onlyEligibleReadyCompletedYard=false}],
            ['native resumed pending','native authored Begin/Set/Start',n=>{n.admission.primaryBefore='held-or-resume'}],
            ['native stage compensation','native authored Begin/Set/Start',n=>{n.admission.productionFlag=1}],
            ['native Begin failure','native authored Begin/Set/Start',n=>{n.admission.returnCode='PROD_CANT'}],
            ['native Set failure','native authored Begin/Set/Start',n=>{n.admission.factorySetSucceeded=false}],
            ['native Start failed even PROD_OK','native authored Begin/Set/Start',n=>{n.admission.startSucceeded=false}],
            ['native pending not witnessed','native authored Begin/Set/Start',n=>{n.admission.post.pendingNativeHandle=0}],
            ['native pending aliases builder','native authored Begin/Set/Start',n=>{n.admission.post.pendingNativeHandle=901}],
            ['native pending wrong owner','native authored Begin/Set/Start',n=>{n.admission.post.pendingOwnerHeap=2}],
            ['native pending already placed','native authored Begin/Set/Start',n=>{n.admission.post.unplaced=false}],
            ['native stage advanced','native authored Begin/Set/Start',n=>{n.admission.post.stage=1}],
            ['native queue additional','native authored Begin/Set/Start',n=>{n.admission.post.queuedCount=1}],
            ['native balance differs','native authored Begin/Set/Start',n=>{n.admission.post.balance=119}],
            ['native insufficient bank','native authored Begin/Set/Start',n=>{n.admission.availableMoneyBefore=119}],
            ['duplicate native house','independent two-house correspondence',n=>{n.roster[1].heap=3}],
            ['duplicate project slot','independent two-house correspondence',(_n,p)=>{p.houses[1].enginePlayer=1}],
            ['swapped actual project houses','loaded canonical roster',(_n,p)=>{p.houses[0].enginePlayer=0;p.houses[1].enginePlayer=1}],
            ['guessed native heap as project index','loaded ordinary nonlimited Structures type',(_n,p)=>{p.type.engineIndex=42}],
            ['other project type','independent type/house/builder binding',(_n,p)=>{p.type.name='DEPOT'}],
            ['native builder alias','independent type/house/builder binding',(_n,p)=>{p.builder.nativeHandle=777}],
            ['native ID guessed as project object','loaded live sole completed primary construction yard',(_n,p)=>{p.builder.engineObjectId=901}],
            ['actual enemy primary yard','loaded live sole completed primary construction yard',(_n,p)=>{p.builder.engineObjectId=w.players[0].getOwnedObjects().find((o:any)=>o.name==='DEPOT').id}],
            ['actual yard cell mismatch','loaded live sole completed primary construction yard',(n,p)=>{n.admission.builder.cell.x=19;p.builder.cell.x=19}],
            ['other project phase','stale project pre-action phase',(_n,p)=>{p.pre.phase='after'}],
            ['multiple project inputs','stale project pre-action phase',(_n,p)=>{p.pre.soleInputForTurn=false}],
            ['wrong project tick','stale project pre-action phase',(_n,p)=>{p.pre.projectTick=40}],
            ['wrong project identity','stale project pre-action phase',(_n,p)=>{p.pre.gameId=9}],
            ['wrong project id frontier','stale project pre-action phase',(_n,p)=>{p.pre.nextObjectId++}],
            ['wrong project admission stamp','stale project admission stamp differs',(_n,p)=>{p.pre.admissionSha256='f'.repeat(64)}],
            ['wrong project map digest','payload digest or loaded project content witness differs',(_n,p)=>{p.projectContent.map='c'.repeat(64)}],
            ['wrong project rules digest','payload digest or loaded project content witness differs',(_n,p)=>{p.projectContent.rules='d'.repeat(64)}],
            ['wrong project setup digest','payload digest or loaded project content witness differs',(_n,p)=>{p.projectContent.setup='e'.repeat(64)}],
            ['wrong queue capacity','loaded empty queue availability/capacity',(_n,p)=>{p.pre.maxItemQuantity++}],
            ['wrong project quote','loaded ordinary quote and sufficient actual project credits',(_n,p)=>{p.pre.quote++}],
            ['wrong project funds','loaded ordinary quote and sufficient actual project credits',(_n,p)=>{p.pre.credits++}],
            ['both authored prices false','loaded ordinary quote and sufficient actual project credits',(n,p)=>{n.admission.post.balance=n.admission.post.purchasePrice=p.pre.quote=121}],
        ];
        for(const [name,reason,mutate] of rejects){
            const n=structuredClone(occurrence),p=structuredClone(witness),b=new Uint8Array(bytes);
            mutate(n,p,b);
            let message='';
            try{await new AuthoredYuri1001ProduceProjection(g).project(n,p,b);}
            catch(error){message=String(error);}
            if(!message.includes(reason)) throw Error(name+': expected refusal '+reason+'; got '+(message||'admitted'));
            expect(w.observe()).toEqual(before);
        }
        for(const b of [bytes.slice(0,26),Uint8Array.from([...bytes,...bytes.slice(14)])])
            await expect(new AuthoredYuri1001ProduceProjection(g).project(occurrence,witness,b)).rejects.toThrow('size');
        let invoked=false;
        const accessor=structuredClone(occurrence);
        Object.defineProperty(accessor.roster,0,{get(){invoked=true;return occurrence.roster[0]}});
        await expect(new AuthoredYuri1001ProduceProjection(g).project(accessor,witness,bytes)).rejects.toThrow('indexed data');
        expect(invoked).toBe(false);
        const projector=new AuthoredYuri1001ProduceProjection(g);
        // Simultaneous duplicate projection is refused even during digest calculation.
        const pending=projector.project(occurrence,witness,bytes);
        await expect(projector.project(occurrence,witness,bytes)).rejects.toThrow('single-use');
        await expect(pending).resolves.toMatchObject({basis:'authored-fixture'});
        expect(w.observe()).toEqual(before);
        const interrupted=new AuthoredYuri1001ProduceProjection(g).project(occurrence,witness,bytes);
        g.update(); // ordinary project turn overlapping asynchronous digest validation
        await expect(interrupted).rejects.toThrow('stale');
        await expect(new AuthoredYuri1001ProduceProjection(g).project(occurrence,witness,bytes)).rejects.toThrow('stale');
    }finally{g.dispose();}
},20000);

test('actual authored scripted world refuses before any whole-game or trigger hash/capture/normalization',async()=>{
    const clean=makeWorld(),scripted=makeWorld(new TextEncoder().encode(mapText()+`
[Tags]
HOLD=0,Authored refusal tag,HOLD
[Triggers]
HOLD=Blue,<none>,Authored refusal trigger,1,1,1,1,0
[Events]
HOLD=1,13,0,99999
[Actions]
HOLD=1,56,0,77,0,0,0,0,A`));
    const g=scripted.game;
    const read=()=>({tick:g.currentTick,nextId:g.nextObjectId.value,
        selection:g.getUnitSelection().captureState(),objects:g.getWorld().getAllObjects().map((o:any)=>[
            o.id,o.name,o.owner?.name,o.position?.tile?.rx,o.position?.tile?.ry,o.isSpawned,o.isDestroyed,o.isDisposed])});
    const hashSpy=spyOn(g,'getHash'),triggerHashSpy=spyOn(g.triggers,'getHash'),
        triggerCaptureSpy=spyOn(g.triggers,'captureState'),normalizeSpy=spyOn(g.triggers as any,'normalizeInstance');
    try{
        expect(g.map.getTriggers()).toHaveLength(1);
        expect(g.triggers.hasScriptedTriggerState()).toBe(true);
        expect(clean.game.triggers.hasScriptedTriggerState()).toBe(false);
        const {occurrence,witness}=await fixture(clean),before=read();
        await expect(new AuthoredYuri1001ProduceProjection(g).project(occurrence,witness,bytes)).rejects.toThrow('scripted trigger/tag/variable scope');
        await expect(describeAuthoredProduceProjectContent(g)).rejects.toThrow('scripted trigger/tag/variable scope');
        expect(hashSpy).not.toHaveBeenCalled();expect(triggerHashSpy).not.toHaveBeenCalled();
        expect(triggerCaptureSpy).not.toHaveBeenCalled();expect(normalizeSpy).not.toHaveBeenCalled();
        expect(read()).toEqual(before);
    }finally{
        hashSpy.mockRestore();triggerHashSpy.mockRestore();triggerCaptureSpy.mockRestore();normalizeSpy.mockRestore();
        clean.game.dispose();g.dispose();
    }
});

test('optional selection capture budgets refuse before copying; default behavior unchanged',()=>{
    const w=makeWorld(),g=w.game,selection=g.getUnitSelection();
    try{
        const yard=w.players[1].getOwnedObjects().find((o:any)=>o.name==='DEPOT');
        // Ordinary local UI selection/control group, not a privileged game-state mutation.
        selection.addToSelection(yard);selection.createGroup(1);
        const before=selection.captureState();
        expect(before).toEqual({selected:[yard.id],groups:[[1,[yard.id]]]});
        expect(selection.captureState({maxSelected:1,maxGroups:1,maxGroupMembers:1})).toEqual(before);
        expect(()=>selection.captureState({maxSelected:0,maxGroups:1,maxGroupMembers:1})).toThrow('Selection capture budget');
        expect(()=>selection.captureState({maxSelected:1,maxGroups:0,maxGroupMembers:1})).toThrow('Selection capture budget');
        expect(()=>selection.captureState({maxSelected:1,maxGroups:1,maxGroupMembers:0})).toThrow('Selection capture budget');
        expect(selection.captureState()).toEqual(before);
    }finally{g.dispose();}
});

test('ordinary same-tick independent Add while digest awaits refuses stale admission, not a partial projection',async()=>{
    const w=makeWorld(),g=w.game;
    try{
        for(let i=0;i<projectTurn;i++)g.update();
        const {occurrence,witness}=await fixture(w);
        const pending=new AuthoredYuri1001ProduceProjection(g).project(occurrence,witness,bytes);
        const action=w.independentActions(projectTurn,false,projectTurn)[1][0] as any;
        action.process();
        expect(g.currentTick).toBe(witness.pre.projectTick);
        expect(w.players[1].production.getQueue(QueueType.Structures).status).toBe(QueueStatus.Active);
        await expect(pending).rejects.toThrow('stale project content or admission changed');
    }finally{g.dispose();}
});

test('fresh witness of actual nonempty project queue is refused after ordinary independent ActionsApi input',async()=>{
    const w=makeWorld(),g=w.game;
    try{
        for(let i=0;i<projectTurn;i++)g.update();
        const action=w.independentActions(projectTurn,false,projectTurn)[1][0] as any;
        expect(action.actionType).toBe(ActionType.UpdateQueue);
        action.process();
        expect(w.players[1].production.getQueue(QueueType.Structures).status).toBe(QueueStatus.Active);
        const {occurrence,witness}=await fixture(w),before=w.observe();
        await expect(new AuthoredYuri1001ProduceProjection(g).project(occurrence,witness,bytes)).rejects.toThrow('empty queue');
        expect(w.observe()).toEqual(before);
    }finally{g.dispose();}
});
