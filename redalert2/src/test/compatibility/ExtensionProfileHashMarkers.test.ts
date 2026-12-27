import {expect,test} from "bun:test";
import {Engine,EngineType} from "@/engine/Engine";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {IniSourceLoader} from "@/engine/IniSourceLoader";
import {MemArchive} from "@/data/vfs/MemArchive";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {VirtualFileSystem} from "@/data/vfs/VirtualFileSystem";
import {ResourceLayer} from "@/data/vfs/ResourceLayer";
import {Crc32} from "@/data/Crc32";
import {binaryStringToUint8Array} from "@/util/string";

test("the combined opted-in profile fingerprints every independent edition/switch marker in canonical order",()=>{
    const e=Engine as any,oldEngine=Engine.getActiveEngine(),oldTheaters=Engine.theaterSettings.get(EngineType.YurisRevenge);
    const append=Crc32.prototype.append;
    let writes:Uint8Array[]=[];
    Crc32.prototype.append=function(bytes:Uint8Array){writes.push(bytes.slice());return append.call(this,bytes);};
    const old=Object.fromEntries(["activeProfile","activeMod","phobosEdition","phobosInclude","phobosInheritance","npatchEdition","modHash","iniSourceLoader","vfs","matchContentEpoch","matchContentPromise","preparedVfsGeneration"].map(k=>[k,e[k]]));
    try{
        Engine.setActiveEngine(EngineType.YurisRevenge);e.activeProfile=GAME_PROFILES.yr;
        const fileArchive=new MemArchive();
        for(const f of ["artmd.ini","aimd.ini","rulesmd.ini",Engine.customRulesFileName,Engine.customArtFileName,Engine.customMpModesFileName,Engine.shroudFileName,...Engine.mixinRulesFileNames.values()])
            fileArchive.addFile(VirtualFile.fromBytes(new Uint8Array(),f));
        const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
        vfs.addArchive(fileArchive,"base",{layer:ResourceLayer.Expansion});e.vfs=vfs;e.iniSourceLoader=new IniSourceLoader(vfs,()=>Engine.getPhobosInheritance(),()=>Engine.getPhobosInclude());
        Engine.theaterSettings.set(EngineType.YurisRevenge,[]);
        const crc=(prefix:Uint8Array[],markers:string[])=>{const c=new Crc32();for(const value of prefix)append.call(c,value);for(const value of [...markers,Engine.getVersion()])append.call(c,binaryStringToUint8Array(value));return c.get();};
        const np="|npatch-v46:extended-169",ph="|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1:exclude-factory-bonus-v1:organic-protection-v1",group="|owned-build-limit-group-v1",groupQueue="|owned-build-limit-queue-v1",vars="|phobos-integer-vars-v2:0.4.0.2",inc="|phobos-include-v1",inherit="|phobos-inheritance-v1";
        const cases:[string[],string[]][]=[
            [[],[]],[["npatch","phobos","phobos-include","phobos-inheritance"],[]],
            [["npatch-extended-169"],[np]],[["phobos-0.4.0.2"],[ph,group,groupQueue,vars]],
            [["phobos-0.4.0.2","phobos-include"],[inc,ph,group,groupQueue,vars]],[["phobos-0.4.0.2","phobos-inheritance"],[inherit,ph,group,groupQueue,vars]],
            [["npatch-extended-169","phobos-0.4.0.2","phobos-include","phobos-inheritance"],[np,inc,inherit,ph,group,groupQueue,vars]],
        ];
        const actual=cases.map(([extensions,selected])=>{const markers=["|refinery-occupancy-v1","|secret-lab-plans-v1","|operator-none-v1:building-fire-v1","|factory-exit-geometry-v1","|player-ground-scatter-v1","|mobile-spotlight-v2","|player-ground-scatter-turn-v1","|house-tunnel-networks-v1","|scripted-house-loss-v1","|garrison-negative-assault-v1","|garrison-hostile-assault-v1","|gunner-empty-rearm-v1","|settled-garrison-primary-checkpoint-v1","|money-crate-additive-v1","|active-generated-crate-checkpoint-v2","|transport-destroy-queue-v1","|trigger-reference-case-v1","|player-ground-transport-approach-v1","|self-healing-cadence-v1","|attached-animation-regeneration-v1","|positive-superweapon-recharge-frames-v1","|powered-charge-drain-v1","|campaign-shell-isolation-v1","|authored-tag-identity-v1","|authored-infantry-subcell-tag-v1","|campaign-selection-action-v1","|pending-campaign-owner-proof-v1","|authored-campaign-trigger-house-v1","|authored-campaign-map-house-v1","|pending-campaign-infantry-death-proof-v1","|pending-solo-campaign-selection-v1","|assigned-airport-descent-checkpoint-v1","|solo-campaign-ordinary-action-identity-v1","|organic-parasite-rocking-cadence-v1","|solo-campaign-outcome-identity-v1","|solo-campaign-automatic-defeat-v1","|ares-independent-armor-flags-v1","|ares-independent-armor-mode-runtime-v1","|building-survivor-side-v1","|grounded-technician-pilot-v1",...selected];Engine.setActiveMod("authored-profile",extensions);writes=[];const hash=Engine.computeModHash();
            const text=writes.map(bytes=>new TextDecoder().decode(bytes));
            expect(text.filter(value=>value.startsWith("|"))).toEqual(markers);expect(text.at(-1)).toBe(Engine.getVersion());
            const prefix=writes.slice(0,writes.length-markers.length-1);expect(hash).toBe(crc(prefix,markers));
            // Hold the shared revision fixed to isolate each extension delta.
            expect(hash===crc(prefix,markers.filter(m=>m!==group))).toBe(!markers.includes(group));
            expect(hash===crc(prefix,markers.filter(m=>m!==groupQueue))).toBe(!markers.includes(groupQueue));
            expect(hash===crc(prefix,markers.map(m=>m===ph?ph.replace(":organic-protection-v1", ""):m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v45:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v44:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v43:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v42:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v41:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v40:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v39:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v37:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v36:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v35:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v34:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v33:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v32:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v31:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v30:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v29:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v28:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v27:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v26:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v25:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===np?"|npatch-v24:extended-169":m))).toBe(!markers.includes(np));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1":m))).toBe(!markers.includes(ph));
            expect(hash===crc(prefix,markers.map(m=>m===ph?"|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1":m))).toBe(!markers.includes(ph));
            // A map may author a shared DockUnload override even on a plain profile.
            expect(hash).not.toBe(crc(prefix,selected));
            // Exclude older peers even with otherwise unchanged stock map/profile data.
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|secret-lab-plans-v1")));
            expect(hash).not.toBe(crc(prefix,markers.map(m=>m==="|operator-none-v1:building-fire-v1"?"|operator-none-v1":m)));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|factory-exit-geometry-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-ground-scatter-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|mobile-spotlight-v2")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-ground-scatter-turn-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|house-tunnel-networks-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|scripted-house-loss-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|garrison-negative-assault-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|garrison-hostile-assault-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|gunner-empty-rearm-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|settled-garrison-primary-checkpoint-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|money-crate-additive-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|active-generated-crate-checkpoint-v2")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|transport-destroy-queue-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|trigger-reference-case-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|player-ground-transport-approach-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|self-healing-cadence-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|attached-animation-regeneration-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|positive-superweapon-recharge-frames-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|powered-charge-drain-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|campaign-shell-isolation-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|authored-tag-identity-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|authored-infantry-subcell-tag-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|campaign-selection-action-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|pending-campaign-owner-proof-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|authored-campaign-trigger-house-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|authored-campaign-map-house-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|pending-campaign-infantry-death-proof-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|pending-solo-campaign-selection-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|assigned-airport-descent-checkpoint-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|solo-campaign-ordinary-action-identity-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|organic-parasite-rocking-cadence-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|solo-campaign-outcome-identity-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|solo-campaign-automatic-defeat-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|ares-independent-armor-flags-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|ares-independent-armor-mode-runtime-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|building-survivor-side-v1")));
            expect(hash).not.toBe(crc(prefix,markers.filter(m=>m!=="|grounded-technician-pilot-v1")));
            return hash;});
        expect(actual[1]).toBe(actual[0]);expect(new Set([actual[0],...actual.slice(2)]).size).toBe(6);
        Engine.setActiveEngine(EngineType.RedAlert2);expect(Engine.getNpatchEdition()).toBe("none");expect(Engine.getPhobosEdition()).toBe("none");expect(Engine.getPhobosInclude()).toBe(false);expect(Engine.getPhobosInheritance()).toBe(false);
        Engine.setActiveEngine(EngineType.YurisRevenge);Engine.setActiveMod(undefined,cases.at(-1)![0]);expect(Engine.computeModHash()).toBe(actual[0]);
    }finally{Crc32.prototype.append=append;Engine.setActiveEngine(oldEngine);Object.assign(e,old);if(oldTheaters)Engine.theaterSettings.set(EngineType.YurisRevenge,oldTheaters);else Engine.theaterSettings.delete(EngineType.YurisRevenge);}
});
