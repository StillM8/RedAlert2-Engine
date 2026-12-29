import {expect,test} from "bun:test";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {runHarvesterNoRefinery,noRefineryCases,type NoRefineryCase} from "../helpers/AresHarvesterNoRefinery";
const S=HarvesterStatus;
type Expectation={waitStock:number;waitBails:number;waitStatus:HarvesterStatus;endTick:number;endCredit:number;endStock:number;endStatus:HarvesterStatus;capture:number|null;reserve:number|null;dock:number|null};
const loaded={waitStock:2,waitBails:7,waitStatus:S.LookingForRefinery};
const ordinaryLate={...loaded,endTick:694,endCredit:1050,endStock:0,endStatus:S.MovingToOreSite,capture:446,reserve:520,dock:663};
const indefinite={...loaded,endTick:1500,endCredit:1000,endStock:2,endStatus:S.LookingForRefinery,capture:null,reserve:null,dock:null};
const expected:Record<NoRefineryCase,Expectation>={
    "auto-late":ordinaryLate,"explicit-late":ordinaryLate,
    "owned-auto":{waitStock:0,waitBails:7,waitStatus:S.MovingToOreSite,endTick:232,endCredit:1050,endStock:0,endStatus:S.MovingToOreSite,capture:null,reserve:58,dock:201},
    "auto-no-refinery":indefinite,"enemy-no-refinery":indefinite,
    "partial-late":{...ordinaryLate,waitStock:1,waitBails:0,endCredit:1025,endStatus:S.LookingForOreSite},
    "partial-no-refinery":{...indefinite,waitStock:1,waitBails:0,endStock:1},
    "depleted-empty-late":{...indefinite,waitStock:0,waitBails:0,waitStatus:S.LookingForOreSite,endTick:1000,endStock:0,endStatus:S.LookingForOreSite,capture:446},
    "no-ore":{...indefinite,waitStock:0,waitBails:0,waitStatus:S.LookingForOreSite,endStock:0,endStatus:S.LookingForOreSite},
    "manual-stop":{...indefinite,endTick:1000,endStatus:S.Idle,capture:448},
    "manual-stop-resume":{...ordinaryLate,endTick:1175,capture:448,reserve:1001,dock:1144},
    "manual-stop-active":{...indefinite,waitStock:1,waitBails:8,waitStatus:S.Idle,endTick:1000,endStock:1,endStatus:S.Idle,capture:446},
    "chrono-late":{...ordinaryLate,endTick:559,dock:528},
    "gem-late":{...ordinaryLate,endCredit:1100},
    "slave-control":{...indefinite,waitStock:1,waitBails:8,waitStatus:S.Idle,endStock:1,endStatus:S.Idle},
};
for(const mode of noRefineryCases)test("actual harvester with no owned refinery: "+mode,()=>{
    const r=runHarvesterNoRefinery(mode),e=expected[mode];
    expect(r.eligible).toBe(mode!=="slave-control");
    expect(r.teleporter).toBe(mode==="chrono-late");
    expect(r.start).toMatchObject({tick:0,credit:1000,stock:0,cargo:{ore:0,gems:0},bails:mode.startsWith("partial")?2:mode==="no-ore"?0:mode==="depleted-empty-late"?1:9,ownRefineries:r.owned?1:0,hp:1000});
    expect(r.waiting).toMatchObject({tick:r.owned?232:400,stock:e.waitStock,bails:e.waitBails,status:e.waitStatus,
        owner:r.owned?"Blue":mode==="enemy-no-refinery"?"Amber":"@@NEUTRAL@@",credit:r.owned?1050:1000,reserved:false,docked:false,
        hp:1000,ownRefineries:r.owned?1:0});
    expect(r.waiting.cargo).toEqual({ore:mode==="gem-late"?0:e.waitStock,gems:mode==="gem-late"?2:0});
    expect(r.waiting.orePresent).toBe(e.waitBails>0);
    if(!r.owned)expect(r.waiting.task).toBeNull();
    expect(r.end).toMatchObject({tick:e.endTick,credit:e.endCredit,stock:e.endStock,bails:e.waitBails,status:e.endStatus,reserved:false,docked:false,ownRefineries:r.owned||r.recover?1:0,hp:1000,engineerLive:!r.recover});
    expect(r.end.orePresent).toBe(e.waitBails>0);
    expect(r.capture).toEqual(e.capture===null?null:{tick:e.capture,owner:"Blue"});
    const reserve=r.transitions.find(x=>x.reserved),dock=r.transitions.find(x=>x.docked),payments=r.transitions.filter(x=>x.credit>1000);
    expect(reserve?.tick??null).toBe(e.reserve);
    expect(dock?.tick??null).toBe(e.dock);
    expect(r.transitions.every(x=>x.stock<=2&&x.stock>=0&&x.bails>=0&&x.hp===1000)).toBe(true);
    expect(r.transitions.filter(x=>!x.ownRefineries).every(x=>!x.reserved&&!x.docked&&x.credit===1000)).toBe(true);
    expect(r.transitions.filter(x=>x.docked).every(x=>x.reserved&&x.owner==="Blue"&&x.credit===1000&&x.stock>0)).toBe(true);
    if(e.endCredit>1000){
        expect(payments).toEqual([r.paid!]);
        expect(r.paid).toMatchObject({tick:e.endTick,owner:"Blue",stock:0,cargo:{ore:0,gems:0},cell:[28,29],credit:e.endCredit});
        expect(dock!.cell).toEqual([28,29]);
        expect(e.endCredit-1000).toBe(dock!.cargo.ore*25+dock!.cargo.gems*50);
    }else{
        expect(r.paid).toBeNull();expect(payments).toEqual([]);
    }
    if(mode.startsWith("manual-stop"))expect(r.stopped).toMatchObject({stock:mode==="manual-stop-active"?1:2,status:S.Idle,credit:1000,task:null});
    if(mode==="manual-stop-resume")expect(r.beforeResume).toMatchObject({tick:1000,stock:2,status:S.Idle,owner:"Blue",credit:1000,task:null});
    if(mode==="chrono-late")expect(r.jump).toMatchObject({before:{tick:520,cell:[31,25],reserved:true},after:{tick:521,cell:[28,29],reserved:true}});
    else expect(r.jump).toBeNull();
    console.log(JSON.stringify({mode,waiting:r.waiting,paid:r.paid,end:r.end,capture:r.capture,reserve:reserve?.tick??null,dock:dock?.tick??null}));
});
test("automatic late-recovery gameplay trace equals the untouched explicit order trace",()=>{
    const a=runHarvesterNoRefinery("auto-late"),b=runHarvesterNoRefinery("explicit-late");
    expect(a.transitions).toEqual(b.transitions);
    expect(a.paid).toEqual(b.paid);
    expect(a.waiting).toEqual(b.waiting);
});
