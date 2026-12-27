import {expect,test} from "bun:test";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {GameStatus} from "@/game/Game";

function fixture(){
    let turn!:SoloPlayTurnManager;
    const notes:string[]=[];
    const game:any={status:GameStatus.Started,currentTick:7,speed:{value:1},
        desiredSpeed:{value:1,onChange:{subscribe(){},unsubscribe(){}}},
        update(){this.currentTick++;notes.push("update");}};
    const queue:any[]=[];
    turn=new SoloPlayTurnManager(game,{}, {dequeueAll:()=>queue.splice(0)},undefined,{
        recordPreTurn(tick){notes.push("pre:"+tick);},
        recordActions(tick,actions){notes.push("records:"+tick+":"+actions.length);}
    });
    turn.init();
    return {turn,game,queue,notes};
}
test("queued live-action and update callbacks execute once at actual committed frontier, despite end stopping further turns",()=>{
    const {turn,game,queue,notes}=fixture();
    try{
        queue.push({process(){
            turn.afterCurrentTurnCommit(()=>notes.push("action-frontier:"+game.currentTick));
            notes.push("action:"+game.currentTick);
        }});
        game.update=()=>{
            notes.push("ending:"+game.currentTick);
            game.status=GameStatus.Ended;turn.setErrorState();
            turn.afterCurrentTurnCommit(()=>notes.push("end-frontier:"+game.currentTick));
            game.currentTick++;
            notes.push("committed:"+game.currentTick);
        };
        expect(turn.doGameTurn(0)).toBe(true);
        expect(notes).toEqual(["pre:7","records:7:1","action:7","ending:7","committed:8","action-frontier:8","end-frontier:8"]);
        expect(turn.doGameTurn(0)).toBe(false);
        expect(notes).toHaveLength(7);
    }finally{turn.dispose();}
});

test("out-of-turn terminal recording uses existing frontier and does not advance or require future tick",()=>{
    const {turn,game,notes}=fixture();
    try{
        game.status=GameStatus.Ended;turn.setErrorState();
        turn.afterCurrentTurnCommit(()=>notes.push("outside:"+game.currentTick));
        expect(notes).toEqual(["outside:7"]);
        expect(turn.doGameTurn(0)).toBe(false);expect(game.currentTick).toBe(7);
    }finally{turn.dispose();}
});

test("a failed simulation update cannot publish queued callbacks, even on later successful turns",()=>{
    const {turn,game,notes}=fixture();
    try{
        game.update=()=>{
            turn.afterCurrentTurnCommit(()=>notes.push("failed-commit"));
            throw Error("fixture update failed");
        };
        expect(()=>turn.doGameTurn(0)).toThrow(/fixture update failed/);
        expect(game.currentTick).toBe(7);expect(notes).toEqual(["pre:7"]);
        game.update=()=>{game.currentTick++;notes.push("retry-success");};
        expect(turn.doGameTurn(0)).toBe(true);
        expect(notes).toEqual(["pre:7","pre:7","retry-success"]);
    }finally{turn.dispose();}
});

test("a disposed turn and post-disposal request cannot publish stale automatic replay",()=>{
    const {turn,game,notes}=fixture();
    try{
        game.update=()=>{
            turn.afterCurrentTurnCommit(()=>notes.push("disposed-commit"));
            turn.dispose();game.currentTick++;
        };
        expect(turn.doGameTurn(0)).toBe(true);
        turn.afterCurrentTurnCommit(()=>notes.push("after-disposed"));
        expect(turn.doGameTurn(0)).toBe(false);expect(notes).toEqual(["pre:7"]);
    }finally{turn.dispose();}
});

test("a callback exception propagates after commit and does not survive to a later turn",()=>{
    const {turn,game,notes}=fixture();
    try{
        game.update=()=>{
            game.currentTick++;
            turn.afterCurrentTurnCommit(()=>{notes.push("callback:"+game.currentTick);throw Error("fixture callback failed");});
        };
        expect(()=>turn.doGameTurn(0)).toThrow(/fixture callback failed/);
        expect(game.currentTick).toBe(8);
        game.update=()=>game.currentTick++;
        expect(turn.doGameTurn(0)).toBe(true);
        expect(notes).toEqual(["pre:7","callback:8","pre:8"]);
    }finally{turn.dispose();}
});

test("zero-tick strict restore-only boundary can commit a callback without advancing game time",()=>{
    const local={},notes:number[]=[];
    const game:any={status:GameStatus.Started,currentTick:0,campaignMode:true,soloCampaignSelection:true,localPlayer:local,
        getSoloCampaignHuman:()=>local,speed:{value:1},desiredSpeed:{value:1,onChange:{subscribe(){},unsubscribe(){}}},
        update(){throw Error("unexpected tick advance");}};
    const turn=new SoloPlayTurnManager(game,local,{dequeueAll:()=>[]},undefined,undefined,{
        records:[],untilTick:0,actionFactory:{},extensionState:{version:1,players:[],attachEffects:[]},
        restoreExtensionState:()=>turn.afterCurrentTurnCommit(()=>notes.push(game.currentTick)),
    });
    try{
        turn.init();expect(turn.isResuming()).toBe(true);
        expect(turn.doGameTurn(0)).toBe(true);
        expect(notes).toEqual([0]);expect(turn.isResuming()).toBe(false);expect(game.currentTick).toBe(0);
    }finally{turn.dispose();}
});

test("late strict resume rejection discards callbacks despite an already advanced catch-up tick",()=>{
    const notes:number[]=[];
    const game:any={status:GameStatus.Started,currentTick:0,speed:{value:1},desiredSpeed:{value:1,onChange:{subscribe(){},unsubscribe(){}}},
        update(){turn.afterCurrentTurnCommit(()=>notes.push(game.currentTick));game.currentTick++;}};
    const turn=new SoloPlayTurnManager(game,{}, {dequeueAll:()=>[]},undefined,undefined,{
        records:[],untilTick:1,actionFactory:{},extensionState:{},restoreExtensionState:()=>{throw Error("strict resume failed");}
    });
    try{
        turn.init();expect(()=>turn.doGameTurn(0)).toThrow(/strict resume failed/);
        expect(game.currentTick).toBe(1);expect(notes).toEqual([]);expect(turn.getErrorState()).toBe(true);
        expect(turn.doGameTurn(0)).toBe(false);
    }finally{turn.dispose();}
});
