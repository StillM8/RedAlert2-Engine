import {expect,test} from "bun:test";
import {occupiedGarrisonCheckpoint} from "../helpers/OccupiedGarrisonCheckpoint";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";

const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
const primary=(read:any)=>read.armed.weapons[0];
for(const [label,neutral,elite,order,postShot,weapon,damage] of [
    ["neutral rookie after shot",true,false,[0,1],true,"UrbanShot",40],
    ["owned reverse entrants after shot",false,false,[1,0],true,"OtherShot",20],
    ["neutral elite first entrant after shot",true,true,[0,1],true,"EliteShot",60],
    ["owned settled before first shot",false,false,[0,1],false,"UrbanShot",40]
] as const)test(label+": strict cold and displaced same-owner settled dynamic primary",()=>{
    const a=occupiedGarrisonCheckpoint(neutral,undefined,elite);let b:typeof a|undefined;
    try{
        a.enter([...order]);
        expect(a.read().people[0].rank).toBe(elite?2:0);
        expect(a.read().roster.occupantObjectIds).toEqual(order.map(i=>a.entrants[i].id));
        expect(a.read().people.every(p=>!p.spawned&&p.own&&p.hp===100)).toBe(true);
        expect(primary(a.read()).name).toBe(weapon);
        // An ordinary statically armed building in the same actual world also
        // fires; its normal v1 state must not be moved onto the garrison path.
        a.standardHit();a.until(()=>a.read().hp===985);
        if(postShot){a.hit();a.until(()=>a.read().hp===985-damage);}
        const saved=a.read(),world=captureWorldState(a.game),extension=captureExtensionState(a.game),save=new Replay();
        expect(primary(saved).state.cooldownTicks).toBe(postShot?29:0);
        expect(saved.standard.weapons[0].name).toBe("StandardShot");
        expect(saved.standard.weapons[0].state.cooldownTicks).toBeGreaterThan(0);
        expect(saved.attack.attackState).toBe(0);expect(saved.attack.currentTargetId).toBeNull();
        save.unserialize(a.save());b=occupiedGarrisonCheckpoint(neutral,save,elite);
        b.step(saved.tick);
        expect(b.read()).toEqual(saved);expect(captureWorldState(b.game)).toEqual(world);
        expect(captureExtensionState(b.game)).toEqual(extension);
        // Displace both real cooldown clocks, but not membership/ownership.
        a.step(12);expect(a.read().tick).toBe(saved.tick+12);
        let randomDraws=0;const game=a.game as any,draw=game.generateRandom,drawInt=game.generateRandomInt;
        game.generateRandom=function(){randomDraws++;return draw.call(this);};
        game.generateRandomInt=function(...args:any[]){randomDraws++;return drawInt.apply(this,args);};
        try{a.restore(clone(world),clone(extension));}finally{game.generateRandom=draw;game.generateRandomInt=drawInt;}
        expect(randomDraws).toBe(0);expect(a.read()).toEqual(saved);
        expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(extension);
        const firstCount=a.events.length;const beforeHP=saved.hp,remaining=primary(saved).state.cooldownTicks;
        a.hit();b.hit();let paired=0;
        for(let i=0;i<80;i++){
            a.step();b.step();expect(b.read()).toEqual(a.read());expect(captureWorldState(b.game).prng).toEqual(captureWorldState(a.game).prng);paired++;
        }
        const next=a.events.slice(firstCount);
        expect(next).toHaveLength(1);expect(next[0].weapon).toBe(weapon);
        expect(next[0].tick).toBeGreaterThanOrEqual(saved.tick+remaining);
        expect(a.read().hp).toBe(beforeHP-damage);expect(primary(a.read()).state.cooldownTicks).toBe(0);
        // Replay catch-up already emitted the old shots; the displaced
        // portion above did not fire, so compare the actual future one.
        expect(b.events.at(-1)).toEqual(next[0]);
        a.leave();b.leave();expect(b.read()).toEqual(a.read());expect(a.read().roster.occupantObjectIds).toEqual([]);
        expect(a.read().armed.weapons).toEqual([null,null,null]);expect(a.read().people.every(p=>p.spawned&&p.own&&p.hp===100)).toBe(true);
        expect(a.read().owner).toBe(neutral?"@@NEUTRAL@@":"Lead");
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));
        expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        console.log(JSON.stringify({label,weapon,rank:saved.people[0].rank,savedTick:saved.tick,savedCooldown:remaining,targetHp:beforeHP,shot:next[0],afterHp:a.read().hp,paired,restoreRngDraws:randomDraws}));
    }finally{a.dispose();b?.dispose();}
},30000);

test("malformed dynamic garrison source, slot, rank and cooldown never mutate the world or equipped instance",()=>{
    const a=occupiedGarrisonCheckpoint();
    try{
        a.enter();a.hit();a.until(()=>a.read().hp===960);
        const world=captureWorldState(a.game),extension=captureExtensionState(a.game),state=a.read(),equipped=a.host.armedTrait.primaryWeapon;
        const host=(s:any)=>s.objects.find(o=>o.id===a.host.id);
        const trait=(s:any,key:string)=>host(s).traits.find(t=>t.key===key);
        const armed=(s:any)=>trait(s,"ArmedTrait").state;
        const garrison=(s:any)=>trait(s,"GarrisonTrait").state;
        const member=(s:any)=>s.limboObjects.find(o=>o.id===state.people[0].id);
        const malformed:[string,(s:any)=>void][]=[
            ["arbitrary loaded other weapon",s=>{armed(s).weapons[0].name="StandardShot";}],
            ["other entrant weapon",s=>{armed(s).weapons[0].name="OtherShot";}],
            ["wrong slot type",s=>{armed(s).weapons[0].type=1;}],
            ["wrong secondary",s=>{armed(s).weapons[1]=clone(armed(s).weapons[0]);}],
            ["wrong death slot",s=>{armed(s).weapons[2]=clone(armed(s).weapons[0]);}],
            ["missing dynamic weapon",s=>{armed(s).weapons[0]=null;}],
            ["missing armed descriptor",s=>{host(s).traits=host(s).traits.filter(t=>t.key!=="ArmedTrait");}],
            ["missing roster descriptor",s=>{host(s).traits=host(s).traits.filter(t=>t.key!=="GarrisonTrait");}],
            ["duplicate armed descriptor",s=>host(s).traits.push(clone(trait(s,"ArmedTrait")))],
            ["unversioned weapon",s=>{armed(s).version=2;}],
            ["invalid special index",s=>{armed(s).specialWeaponIndex=1;}],
            ["invalid guard range override",s=>{armed(s).guardWeaponRangeOverride=7;}],
            ["negative cooldown",s=>{armed(s).weapons[0].state.cooldownTicks=-1;}],
            ["nonintegral cooldown",s=>{armed(s).weapons[0].state.cooldownTicks=1.5;}],
            ["active burst",s=>{armed(s).weapons[0].state.burstsLeft=1;}],
            ["bad weapon codec",s=>{armed(s).weapons[0].state.version=2;}],
            ["rank/weapon mismatch",s=>{member(s).core.veteranState.level=2;}],
            ["missing rank",s=>{delete member(s).core.veteranState;}],
            ["invalid rank",s=>{member(s).core.veteranState.level=99;}],
            ["reversed source/weapon mismatch",s=>{garrison(s).occupantObjectIds.reverse();}],
            ["duplicate roster member",s=>{garrison(s).occupantObjectIds.push(state.people[0].id);}],
            ["unresolved roster member",s=>{garrison(s).occupantObjectIds[0]=99999;}],
            ["wrong occupant host ref",s=>{member(s).traits.find(t=>t.key==="AresGarrisonOccupantTrait").state.buildingId=a.target.id;}],
            ["missing occupant host ref",s=>{member(s).traits=member(s).traits.filter(t=>t.key!=="AresGarrisonOccupantTrait");}],
            ["ordinary transport instead",s=>{member(s).limbo.inTransport=true;}],
            ["wrong occupant owner",s=>{member(s).ownerIndex=a.target.owner.playerListIndex;}],
            ["unresolved retained owner",s=>{garrison(s).trueOwnerPlayerIndex=999;}],
            ["weapon before source roster",s=>{const arr=host(s).traits;const i=arr.indexOf(trait(s,"ArmedTrait"));arr.unshift(arr.splice(i,1)[0]);}],
            ["active attack state",s=>{trait(s,"AttackTrait").state.attackState=2;}],
        ];
        for(const [label,mutate] of malformed){
            const bad=clone(world);mutate(bad);
            bad.players.find(p=>p.index===a.local.playerListIndex)!.credits+=37;
            bad.objects.find(o=>o.id===a.target.id)!.core.healthHitPoints=111;
            const game=a.game as any,draw=game.generateRandom,drawInt=game.generateRandomInt;let rng=0;
            game.generateRandom=function(){rng++;return draw.call(this);};
            game.generateRandomInt=function(...args:any[]){rng++;return drawInt.apply(this,args);};
            try{expect(()=>a.restore(bad)).toThrow();}finally{game.generateRandom=draw;game.generateRandomInt=drawInt;}
            expect(rng).toBe(0);expect(a.read()).toEqual(state);
            expect(a.host.armedTrait.primaryWeapon).toBe(equipped);
            expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(extension);
            console.log("REJECTED",label);
        }
        // Known real active attack remains deliberately unsupported, while
        // the saved settled cooldown phase above never creates a new task codec.
        a.hit();a.step();const active=captureWorldState(a.game),hash=a.game.getHash();
        const task=active.objects.find(o=>o.id===a.host.id)!.traits.find(t=>t.key==="UnitOrderTrait")!.state as any;
        expect(task.tasks.length).toBeGreaterThan(0);
        expect(()=>a.restore(active)).toThrow(/Unsupported active occupied garrison checkpoint/);
        expect(a.game.getHash()).toBe(hash);expect(a.host.armedTrait.primaryWeapon).toBe(equipped);
    }finally{a.dispose();}
},30000);

test("strict garrison preflight retains stable captured trait identities when a bundler renames constructors",()=>{
    const a=occupiedGarrisonCheckpoint();let b:typeof a|undefined;
    const renamed:{ctor:Function;descriptor:PropertyDescriptor}[]=[];
    try{
        a.enter();a.hit();a.until(()=>a.read().hp===960);
        // Mimic actual bundler symbol disambiguation on the real local
        // constructor objects, not forged saved key strings. The browser
        // bundle independently produces a real AttackTrait2.
        const actual=[a.host.garrisonTrait,a.host.armedTrait,a.host.attackTrait,a.host.unitOrderTrait,a.entrants[0].aresGarrisonOccupantTrait];
        const expected=["GarrisonTrait","ArmedTrait","AttackTrait","UnitOrderTrait","AresGarrisonOccupantTrait"];
        const before=clone(captureWorldState(a.game)),beforeExtension=clone(captureExtensionState(a.game));
        expect(actual.map(trait=>trait.deterministicStateKey)).toEqual(expected);
        for(const trait of actual){
            const ctor=trait.constructor as Function,descriptor=Object.getOwnPropertyDescriptor(ctor,"name")!;
            renamed.push({ctor,descriptor});Object.defineProperty(ctor,"name",{...descriptor,value:"Bundled"+descriptor.value+"2"});
        }
        const world=captureWorldState(a.game),extension=captureExtensionState(a.game),saved=a.read(),save=new Replay();
        const keys=world.objects.find(o=>o.id===a.host.id)!.traits.map(t=>t.key);
        // Real constructor spellings changed, but the persisted wire keys and
        // all captured state must remain byte-equivalent to the pre-rename capture.
        expect(actual.map(trait=>trait.constructor.name)).toEqual(renamed.map(({descriptor})=>"Bundled"+descriptor.value+"2"));
        expect(actual.map(trait=>trait.deterministicStateKey)).toEqual(expected);
        for(const key of expected.slice(0,4))expect(keys).toContain(key);
        expect(keys.some(key=>key.startsWith("Bundled"))).toBe(false);
        const occupantKeys=world.limboObjects.find(o=>o.id===a.entrants[0].id)!.traits.map(t=>t.key);
        expect(occupantKeys).toContain(expected[4]);expect(occupantKeys.some(key=>key.startsWith("Bundled"))).toBe(false);
        expect(clone(world)).toEqual(before);expect(clone(extension)).toEqual(beforeExtension);
        save.unserialize(a.save());b=occupiedGarrisonCheckpoint(true,save);b.step(saved.tick);
        expect(b.read()).toEqual(saved);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(extension);
        a.hit();b.hit();
        for(let i=0;i<40;i++){a.step();b.step();expect(b.read()).toEqual(a.read());}
        expect(a.read().hp).toBe(920);expect(b.events.at(-1)).toEqual(a.events.at(-1));
        console.log("RENAMED_BUNDLE_STABLE_IDENTITIES",expected,a.events.at(-1));
    }finally{
        a.dispose();b?.dispose();
        for(const {ctor,descriptor} of renamed.reverse())Object.defineProperty(ctor,"name",descriptor);
    }
},30000);
