import { startOpenTransportScenario } from "./OpenTransportScenario";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { WorldSound } from "@/engine/sound/WorldSound";
import { EventType } from "@/game/event/EventType";
import { ChannelType } from "@/engine/sound/ChannelType";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

export interface CloakSoundSettings {
    cloakable?: boolean;
    cloak?: string;
    decloak?: string;
    globalCloak?: string;
    globalDecloak?: string;
    otherSectionDecloak?: string;
    silentFire?: boolean;
}

/** Real unit/state transitions and the GameScreen's presentation handlers.
 * Only the final audio device is replaced by a recording sink: no clip,
 * music, audio file, external request, or patched executable is needed. */
export function startNpatchCloakSoundScenario(settings: CloakSoundSettings = {}, edition: NpatchEdition = "extended-169") {
    const key = (k: string, v?: string) => v === undefined ? "" : k + "=" + v;
    const g = startOpenTransportScenario("default", {npatchEdition:edition, overlay:`[General]
CloakDelay=0.025
${key("DecloakSound",settings.otherSectionDecloak)}
[AudioVisual]
${key("CloakSound",settings.globalCloak)}
${key("DecloakSound",settings.globalDecloak)}
[VAN]
Cloakable=${settings.cloakable === false ? "no" : "yes"}
${key("CloakSound",settings.cloak)}
${key("DecloakSound",settings.decloak)}
[OwnShot]
DecloakToFire=${settings.silentFire ? "no" : "yes"}
`});
    const game = g.game, local = game.getPlayerByName("Blue");
    const van = game.world.getAllObjects().find(o => o.name === "VAN")!;
    let currentObject: number | undefined;
    type AudioCall = {tick: number; target?: number; id: string; channel: string | number; volume: number; loops: number};
    const audio: AudioCall[] = [], events: {tick: number; unit: number; active: boolean}[] = [];
    // Stable authored specs make the real WorldSound route run all the way
    // into the ordinary (non-looping) effect playback backend.
    const specs = new Map<string|number, any>();
    const sink = {
        getSoundSpec(id: string|number) {
            if (!specs.has(id)) specs.set(id,{name:String(id),type:[],control:new Set(),volume:100,limit:0});
            return specs.get(id);
        },
        playWithOptions(spec:any,channel:ChannelType,volume:number,_pan:number,_limit:number,loops:number) {
            audio.push({tick:game.currentTick,target:currentObject,id:spec.name,channel,volume,loops});
            return undefined;
        },
        play() {},
    };
    const worldSound = new WorldSound(sink as any,local as any,undefined as any,undefined as any,
        undefined as any,game.world as any,undefined as any,undefined as any);
    const observeWorldSound = {playEffect(key:any,target:any,owner:any,gain?:number,loopGain?:number) {
        const previous = currentObject;
        currentObject = target.id;
        try { return worldSound.playEffect(key,target,owner,gain,loopGain); }
        finally {currentObject=previous;}
    }};
    const sound = new SoundHandler(game,observeWorldSound,{play(){}},sink,game.events,{}, {},local);
    const unsub = game.events.subscribe(EventType.ObjectCloakChange,(e:any)=>{
        if(e.target === van)events.push({tick:game.currentTick,unit:van.id,active:e.target.cloakableTrait.isCloaked()});
    });
    sound.init();
    return {
        step: g.step,
        attack: g.attack,
        read: () => ({...g.read(),id:van.id,events:events.slice(),audio:audio.slice(),effectChannel:ChannelType.Effect}),
        dispose: () => { sound.dispose(); unsub(); g.dispose(); },
    };
}
