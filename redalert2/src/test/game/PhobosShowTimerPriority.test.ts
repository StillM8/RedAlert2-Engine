import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { AllianceStatus } from "@/game/Alliances";
import { GameSpeed } from "@/game/GameSpeed";
import { SuperWeaponTimers } from "@/gui/screen/game/component/hud/SuperWeaponTimers";
import { formatTimeDuration } from "@/util/format";
import { startAuthoredNpatchSkirmish } from "../helpers/AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "../helpers/AuthoredRelayContent";

const names=["North","East","South","West"] as const;
type Name=typeof names[number];
type Draw={text:string,color:string,y:number};
function battle(priorities:(string|undefined)[], stock=false, controls=false){
    const cfg=rules.clone(), graphics=art.clone();
    const provider=(a:string,b:string)=>`Strength=1000\nArmor=steel\nOwner=Indigo,Ochre\nPower=100\nSuperWeapon=${a}\nSuperWeapon2=${b}`;
    cfg.mergeWith(new IniFile(`[BuildingTypes]
1=HUBA
2=HUBB
[HUBA]
${provider("North","East")}
[HUBB]
${provider("South","West")}
[SuperWeaponTypes]
${names.map((n,i)=>`${i}=${n}`).join("\n")}
${names.map((n,i)=>`[${n}]
Type=IronCurtain
Action=IronCurtain
UIName=${n}
DisableableFromShell=no
IsPowered=no
RechargeTime=1
SW.InitialReady=no
ShowTimer=${controls&&n==="East"?"no":"yes"}
${controls?`SW.TimerVisibility=${["owner","all","allies","enemies"][i]}`:""}
${priorities[i]!==undefined?`ShowTimer.Priority=${priorities[i]}`:""}`).join("\n")}`));
    graphics.mergeWith(new IniFile("[HUBA]\nFoundation=1x1\n[HUBB]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored timer priority owners
MultiplayerOnly=yes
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
1=26026${controls?"\n2=24030":""}
[Structures]
0=Blue,HUBA,256,19,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,HUBB,256,27,23,0,None,0,0,1,Guard,0,0,0,0,0${controls?"\n2=Azure,DEPOT,256,30,24,0,None,0,0,1,Guard,0,0,0,0,0":""}`);
    const s=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,controls,stock?"none":"0.4.0.2");
    for(let i=0;i<3;i++)s.turns.doGameTurn(s.game.currentTick*s.turns.getTurnMillis());
    const blue=s.local, amber=s.game.getPlayerByName("Amber");
    const azure=controls?s.game.getPlayerByName("Azure"):undefined;
    const players=azure?[blue,amber,azure]:[blue,amber];
    const sw=(name:Name)=>players.flatMap(p=>p.superWeaponsTrait.getAll()).find(w=>w.name===name);
    const actual=()=>players.flatMap(p=>p.superWeaponsTrait.getAll().map(w=>w.name));
    function render(observer=false,otherTimers=false){
        // Keep the actual onFrame collection, visibility, sorting, stale
        // signature and bottom-up layout. Replace only DOM/canvas creation
        // and drawLine's rasterization with a deterministic 20px line sink.
        const calls:Draw[]=[];
        const view=Object.create(SuperWeaponTimers.prototype) as SuperWeaponTimers;
        Object.assign(view,{props:{width:200,height:500,players,localPlayer:observer?undefined:blue,
            alliances:s.game.alliances,countdownTimer:s.game.countdownTimer,
            stalemateDetectTrait:otherTimers?{isStale:()=>true,getCountdownTicks:()=>45*GameSpeed.BASE_TICKS_PER_SECOND}:undefined,
            strings:{get:(id:string)=>id}},ctx:{clearRect(){}},texture:{needsUpdate:false},
            drawLine:(text:string,color:string,y:number)=>{calls.push({text,color,y});return 20;}});
        view.onFrame(1000);
        return calls;
    }
    const labels=(calls:Draw[])=>calls.map(c=>c.text.split("   ")[0]);
    function verifyRegistered(){
        expect(blue.superWeaponsTrait.getAll().map(w=>w.name).sort()).toEqual(["East","North"]);
        expect(amber.superWeaponsTrait.getAll().map(w=>w.name).sort()).toEqual(["South","West"]);
        expect(actual().length).toBe(4);
        expect(names.every(n=>sw(n).getTimerSeconds()>0)).toBe(true);
    }
    return {...s,blue,amber,azure,sw,actual,render,labels,verifyRegistered,close(){s.turns.dispose();s.game.dispose();}};
}

test("selected Phobos visible superweapon timers sort across real owners ascending from top",()=>{
    const b=battle(["9","-4","+2",undefined]);
    try{
        b.verifyRegistered();expect(b.game.rules.phobosEdition).toBe("0.4.0.2");
        expect(names.map(n=>b.sw(n).rules.phobosShowTimerPriority)).toEqual([9,-4,2,0]);
        const before=b.game.getHash(), original=b.actual(), result=b.render();
        expect(b.labels(result)).toEqual(["North","South","West","East"]);
        expect(result.map(c=>c.y)).toEqual([480,460,440,420]);
        expect(b.labels([...result].sort((a,c)=>a.y-c.y))).toEqual(["East","West","South","North"]);
        expect(result.map(c=>c.color)).toEqual([b.blue,b.amber,b.amber,b.blue].map(p=>p.color.asHexString()));
        expect(result.map(c=>c.text)).toEqual((["North","South","West","East"] as const).map(n=>n+"   "+formatTimeDuration(Math.floor(b.sw(n).getTimerSeconds()),true)));
        expect(b.actual()).toEqual(original);expect(b.game.getHash()).toBe(before);
    }finally{b.close();}
});

test("selected equal and malformed timer priorities retain engine tie order",()=>{
    for(const malformed of ["bad","1.5","10%","2147483648","-2147483649",""]){
        const b=battle(["0",malformed,undefined,"+0"]);
        try{b.verifyRegistered();expect(names.map(n=>b.sw(n).rules.phobosShowTimerPriority)).toEqual([0,0,0,0]);
            expect(b.labels(b.render())).toEqual(b.actual());
        }finally{b.close();}
    }
    const b=battle(["2147483647","-2147483648","2147483647","-2147483648"]);
    try{b.verifyRegistered();const baseline=b.actual();
        expect(b.labels(b.render())).toEqual([...baseline.filter(n=>n==="North"||n==="South"),...baseline.filter(n=>n==="East"||n==="West")]);
    }finally{b.close();}
});

test("timer priority never exposes hidden defeated owner ally or enemy timers",()=>{
    const b=battle(["3","99","-9","8"],false,true);
    try{
        b.verifyRegistered();expect(b.sw("East").rules.showTimer).toBe(false);
        const azure=b.azure!;
        expect(azure.isCombatant()).toBe(true);
        expect(azure.getOwnedObjects().some(o=>o.name==="DEPOT"&&o.isSpawned&&!o.isDestroyed)).toBe(true);
        expect(azure.superWeaponsTrait.getAll()).toEqual([]);
        expect(b.game.alliances.isFixedAlliance()).toBe(false);
        expect(b.game.alliances.areAllied(b.blue,azure)).toBe(true);
        // Preserve the helper's real starting team, then legally break it so
        // an actual third hostile combatant remains when Blue and Amber ally.
        b.game.alliances.breakAlliance(b.blue,azure);
        expect(b.game.alliances.areAllied(b.blue,azure)).toBe(false);
        expect(b.game.alliances.areAllied(b.amber,azure)).toBe(false);
        expect(b.game.alliances.areAllied(b.blue,b.amber)).toBe(false);
        expect(b.labels(b.render())).toEqual(["West","North"]);
        expect(b.game.alliances.canFormAlliance(b.blue,b.amber)).toBe(true);
        const alliance=b.game.alliances.setAlliance(b.blue,b.amber,AllianceStatus.Formed);
        expect(alliance.status).toBe(AllianceStatus.Formed);
        expect(b.game.alliances.areAllied(b.blue,b.amber)).toBe(true);
        expect(b.game.alliances.areAllied(b.blue,azure)).toBe(false);
        expect(b.game.alliances.areAllied(b.amber,azure)).toBe(false);
        expect(b.labels(b.render())).toEqual(["North","South"]);
        expect(b.labels(b.render(true))).toEqual(["South"]);
        // Explicit presentation control with actual registered SWs still
        // present, so defeated filtering is independently observable.
        b.amber.defeated=true;
        expect(b.amber.superWeaponsTrait.getAll().length).toBe(2);
        expect(b.labels(b.render())).toEqual(["North"]);
    }finally{b.close();}
});

test("priority preserves countdown stalemate and blackout line coordinates",()=>{
    const b=battle(["9","-4","+2",undefined]);const stock=battle(["9","-4","+2",undefined],true);
    try{
        for(const x of [b,stock]){
            x.verifyRegistered();x.game.countdownTimer.setSeconds(30);x.game.countdownTimer.start();
            x.blue.powerTrait.setBlackoutFor(20*GameSpeed.BASE_TICKS_PER_SECOND,x.game);
        }
        const special=(rows:Draw[])=>rows.filter(r=>!names.some(n=>r.text.startsWith(n+"   ")));
        const got=b.render(false,true), legacy=stock.render(false,true);
        expect(special(got)).toEqual(special(legacy));
        expect(special(got).map(r=>r.y)).toEqual([480,460,400]);
        expect(special(got).map(r=>r.text)).toEqual(["TS:StalemateTimer   00:45","00:30","MSG:BlackoutTimer   00:20"]);
        expect(b.labels(got)).toEqual(["TS:StalemateTimer","00:30","North","South","MSG:BlackoutTimer","West","East"]);
    }finally{stock.close();b.close();}
});

test("stock profile ignores authored superweapon timer priorities",()=>{
    const b=battle(["-10","20","-30","40"],true);
    try{b.verifyRegistered();expect(b.game.rules.phobosEdition).toBe("none");
        expect(names.map(n=>b.sw(n).rules.phobosShowTimerPriority)).toEqual([0,0,0,0]);
        expect(b.labels(b.render())).toEqual(b.actual());
    }finally{b.close();}
});
