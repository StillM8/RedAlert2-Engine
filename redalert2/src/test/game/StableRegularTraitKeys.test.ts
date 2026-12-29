import {expect,test} from "bun:test";
import {readdirSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import ts from "typescript";
import {InvulnerableTrait,IronCurtainTrait} from "@/game/gameobject/trait/InvulnerableTrait";
import {RadarTrait} from "@/game/player/trait/RadarTrait";
import {AmmoTrait} from "@/game/gameobject/trait/AmmoTrait";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {createQualifiedWorld} from "@/test/helpers/DeterministicRestoreHarness";

// Class spellings that were the regular v1 wire keys before explicit identity.
// The authored inventory is independent of the runtime constructor.name.
const literals="AmmoTrait AresAttachEffectTrait AresFirestormWallTrait AresGarrisonOccupantTrait AresPassengerTurretTrait AresPoweredByTrait AresSpotlightTrait AresVeteranAbilityTrait AresWarheadEffectTrait ArmedTrait AttackTrait BerserkTrait CloakableTrait DeployerTrait DisguiseTrait DockTrait EmpTrait FlashTrait GarrisonTrait HarvesterTrait HealthTrait InvulnerableTrait IronCurtainTrait MagnetizedTrait MindControllableTrait MindControllerTrait MoveTrait ParasiteableTrait PoweredTrait PrismSupportTrait RobotControlTrait SuppressionTrait TemporalTrait TntChargeTrait TransportTrait TurretTrait UnitOrderTrait UnitReloadTrait VeteranTrait PowerTrait RadarTrait".split(" ");
const established:Record<string,string>={
    AresBuildingUpgradeTrait:"ares-building-upgrades",AresCarryallTrait:"ares-carryall-hold",
    AresSabotageChargeTrait:"ares-sabotage-charge",AresSecretLabPlanTrait:"ares-secret-lab-plan",
    AutoRepairTrait:"AutoRepairTrait",IdleActionTrait:"IdleActionTrait",OilDerrickTrait:"OilDerrickTrait",
    PhobosShieldTrait:"PhobosShieldTrait",SelfHealingTrait:"self-healing",AresTunnelNetworksTrait:"ares-tunnel-networks",
};
const sourceDirs=["../../game/gameobject/trait","../../game/player/trait"];
const nameOf=(node:ts.NamedDeclaration)=>node.name&&ts.isIdentifier(node.name)?node.name.text:undefined;
const isStatic=(node:ts.PropertyDeclaration)=>node.modifiers?.some(m=>m.kind===ts.SyntaxKind.StaticKeyword)??false;
const isReadonly=(node:ts.PropertyDeclaration)=>node.modifiers?.some(m=>m.kind===ts.SyntaxKind.ReadonlyKeyword)??false;
test("every regular persisted object and player trait has its own stable wire key",()=>{
    const classes=new Map<string,{node:ts.ClassDeclaration,source:ts.SourceFile}>();
    for(const dir of sourceDirs){
        const base=resolve(import.meta.dir,dir);
        for(const file of readdirSync(base).filter(n=>n.endsWith(".ts")).sort()){
            const source=ts.createSourceFile(file,readFileSync(resolve(base,file),"utf8"),ts.ScriptTarget.Latest,true);
            for(const node of source.statements)if(ts.isClassDeclaration(node)&&node.name){
                expect(classes.has(node.name.text)).toBe(false);classes.set(node.name.text,{node,source});
            }
        }
    }
    const direct=new Set([...classes].filter(([,c])=>c.node.members.some(m=>["captureState","serializeState"].includes(nameOf(m)??"")&&(ts.isMethodDeclaration(m)||ts.isPropertyDeclaration(m)))).map(([n])=>n));
    // Include exported regular subclasses which inherit the codec.
    for(let changed=true;changed;){
        changed=false;
        for(const [n,c] of classes)if(!direct.has(n)&&c.node.heritageClauses?.some(h=>h.token===ts.SyntaxKind.ExtendsKeyword&&h.types.some(t=>ts.isIdentifier(t.expression)&&direct.has(t.expression.text)))){
            direct.add(n);changed=true;
        }
    }
    expect([...direct].sort()).toEqual([...literals,...Object.keys(established),"AresHunterSeekerTrait"].sort());
    for(const name of [...literals,...Object.keys(established)]){
        const c=classes.get(name)!;
        const keys=c.node.members.filter((m):m is ts.PropertyDeclaration=>ts.isPropertyDeclaration(m)&&nameOf(m)==="deterministicStateKey");
        expect(keys).toHaveLength(1);
        const key=keys[0];
        expect(isStatic(key)).toBe(false);expect(isReadonly(key)).toBe(true);
        const initializer=key.initializer!;
        if(name==="SelfHealingTrait"){
            expect(ts.isIdentifier(initializer)&&initializer.text==="SELF_HEALING_STATE_KEY").toBe(true);
            const declarations=c.source.statements.filter(ts.isVariableStatement).flatMap(s=>[...s.declarationList.declarations]);
            const literal=declarations.find(d=>ts.isIdentifier(d.name)&&d.name.text==="SELF_HEALING_STATE_KEY")?.initializer;
            expect(!!literal&&ts.isStringLiteral(literal)&&literal.text===established[name]).toBe(true);
        }else expect(ts.isStringLiteral(initializer)&&initializer.text===(established[name]??name)).toBe(true);
    }
    const attached=classes.get("AresHunterSeekerTrait")!.node;
    expect(attached.members.some(m=>ts.isPropertyDeclaration(m)&&nameOf(m)==="deterministicStateKey")).toBe(false);
    expect(attached.members.some(m=>ts.isPropertyDeclaration(m)&&nameOf(m)==="runtimeAttachKey"&&isStatic(m)&&isReadonly(m))).toBe(true);
});

test("ordinary and inherited wire keys do not follow renamed runtime constructors",()=>{
    const ammo=new AmmoTrait(4),radar=new RadarTrait(),protection=new InvulnerableTrait(),iron=new IronCurtainTrait();
    const objects=[ammo,radar,protection,iron];
    const expected=["AmmoTrait","RadarTrait","InvulnerableTrait","IronCurtainTrait"];
    const source=createQualifiedWorld({seed:8154,objectCount:6});
    const target=createQualifiedWorld({seed:8154,objectCount:6});
    source.actors[0].traits.add(ammo);source.actors[1].traits.add(protection);source.actors[2].traits.add(iron);
    source.players[0].traits.add(radar);
    target.actors[0].traits.add(new AmmoTrait(4,1));target.actors[1].traits.add(new InvulnerableTrait());
    target.actors[2].traits.add(new IronCurtainTrait());target.players[0].traits.add(new RadarTrait());
    const before=objects.map(t=>t.captureState());
    const wire=JSON.parse(JSON.stringify(captureWorldState(source.game)));
    for(const [i,key] of [[0,"AmmoTrait"],[1,"InvulnerableTrait"],[2,"IronCurtainTrait"]] as const)
        expect(wire.objects[i].traits.some((t:any)=>t.key===key)).toBe(true);
    expect(wire.players[0].traits.some((t:any)=>t.key==="RadarTrait")).toBe(true);
    const names=objects.map(t=>Object.getOwnPropertyDescriptor(t.constructor,"name")!);
    try{
        objects.forEach((t,i)=>Object.defineProperty(t.constructor,"name",{...names[i],value:"BundledTrait"+i}));
        expect(objects.map(t=>t.deterministicStateKey)).toEqual(expected);
        expect(objects.map(t=>t.captureState())).toEqual(before);
        expect(JSON.parse(JSON.stringify(captureWorldState(source.game)))).toEqual(wire);
        restoreWorldState(target.game,wire,{strict:true,createObject:()=>undefined,spawnObject:()=>undefined,unspawnObject:()=>undefined});
        expect(JSON.parse(JSON.stringify(captureWorldState(target.game)))).toEqual(wire);
    }finally{objects.forEach((t,i)=>Object.defineProperty(t.constructor,"name",names[i]));}
});
