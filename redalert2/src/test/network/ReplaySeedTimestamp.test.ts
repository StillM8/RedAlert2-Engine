import {expect,test} from "bun:test";
import {replaySeedTimestamp} from "@/network/gamestate/ReplaySeedTimestamp";
import {Prng} from "@/game/Prng";
import {AiDifficulty} from "@/game/gameopts/GameOpts";

const opts={humanPlayers:[{name:"Blue",countryId:-2,colorId:-2,startPos:0,teamId:0}],
    aiPlayers:[{difficulty:AiDifficulty.Medium,countryId:-2,colorId:-2,startPos:1,teamId:1}]};
test("reserved offline skirmish ID round-trips the launcher seed without altering header units",()=>{
    const seconds=1798358400,expected=seconds*1000;
    expect(replaySeedTimestamp("0",seconds,opts)).toBe(expected);
    expect(Prng.factory("0",replaySeedTimestamp("0",seconds,opts)).captureState()).toEqual(Prng.factory("0",expected).captureState());
    expect(Prng.factory("0",seconds).getHash()).not.toEqual(Prng.factory("0",expected).getHash());
});
test("only the known reserved ID, one human, actual AI and offline skirmish options qualify",()=>{
    const t=1798358400;
    for(const id of ["1","00","42","server-id","campaign:BEACON",""])expect(replaySeedTimestamp(id,t,opts)).toBe(t);
    for(const variant of [
        {...opts,isCampaign:true}, {...opts,campaign:{battleId:"BEACON"}},
        {...opts,cncNetSession:{}},{...opts,cncNetInitialAlliances:{}},
        {...opts,aiPlayers:[]},{...opts,aiPlayers:[undefined]},
        {...opts,humanPlayers:[]},{...opts,humanPlayers:[opts.humanPlayers[0],opts.humanPlayers[0]]}
    ])expect(replaySeedTimestamp("0",t,variant as any)).toBe(t);
    expect(replaySeedTimestamp("0",t,{})).toBe(t);
});
