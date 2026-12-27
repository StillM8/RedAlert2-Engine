import { expect, test } from 'bun:test';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveHousePlayer, resolveHousePlayers } from '../../game/trigger/HouseReference';

test('native player-at-start aliases use unique actual waypoint ownership, not array order, country or nickname', () => {
    const blue = {name:'Blue',startLocation:5};
    const amber = {name:'Amber',startLocation:0};
    const ai = {name:'@@AI1@@',startLocation:2, isAi:true};
    const observer = {name:'Spawn6',isObserver:true,startLocation:5};
    const context = {getAllPlayers:()=>[blue,amber,ai,observer]};
    expect(resolveHousePlayer(context,'Spawn6')).toBe(blue);
    expect(resolveHousePlayer(context,'<Player @ A>')).toBe(amber);
    expect(resolveHousePlayer(context,4477)).toBe(ai);
    expect(resolveHousePlayers(context,'Spawn6')).toEqual([blue]);
    expect(resolveHousePlayer(context,'Spawn2')).toBeUndefined();
    expect(resolveHousePlayer(context,4483)).toBeUndefined();
    const ambiguous={getAllPlayers:()=>[blue,{name:'other',startLocation:5}]};
    expect(resolveHousePlayer(ambiguous,'Spawn6')).toBeUndefined();
    expect(resolveHousePlayers(ambiguous,4480)).toEqual([]);
    const campaign={campaignMode:true,getAllPlayers:()=>[blue,{name:'Spawn6',startLocation:3}]};
    expect(resolveHousePlayer(campaign,'Spawn6')?.startLocation).toBe(3);
});

import { projectFixedCnCNetSpawns } from '../../network/cncnet/CnCNetFixedSpawnPlan';
import { authoredSpawn,authoredGeneratedMap,expectedProjection,playFixedSpawnPlan,playIndependentSpawnOracle } from '../helpers/CnCNetFixedSpawnScenario';
test('pinned launcher projection sorts human colors, appends AI, binds sparse actual waypoints from both peers',()=>{
    const map=authoredGeneratedMap();
    expect(projectFixedCnCNetSpawns(authoredSpawn(),map)).toEqual(expectedProjection);
    expect(projectFixedCnCNetSpawns(authoredSpawn(true),map)).toEqual(expectedProjection);
    // Native co-located starting cells are distinct waypoint IDs after XNA rewrite.
    expect(projectFixedCnCNetSpawns(authoredSpawn(),map.replace('2=26026','2=19019')).stackedCells).toBe(true);
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn().replace('Multi1=5','Multi1=0'),map)).toThrow('Multiple houses');
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn().replace('Multi1=5','Multi1=-1'),map)).toThrow('fixed start');
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn().replace('Multi1=5','Multi1=1'),map)).toThrow('absent');
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn().replace('Color=5','Color=2'),map)).toThrow('Duplicate game color');
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn().replace('IsSpectator=False','IsSpectator=True'),map)).toThrow('Observers');
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn().replace('Multi3=1\n[HouseCountries]','[HouseCountries]'),map)).toThrow('AI color');
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn(),map.replace('0=19019','00=19019'))).toThrow('Noncanonical');
    expect(()=>projectFixedCnCNetSpawns(authoredSpawn().replace('[HouseColors]','[HouseColors]\nMulti1=7'),map)).toThrow('Unexpected house override');
});
test('real generated co-op map grants pre-placed objects to distinct sparse starters, fires native-number transfer and moves the human scout',()=>{
    const expected={
        starters:[['Blue',5,29,23],['Amber',0,19,19],['@@AI1@@',2,26,26]],
        placements:['@@AI1@@:MECHANIC:26,24','@@AI1@@:VAN:23,22','Amber:DEPOT:27,22','Blue:MECHANIC:20,22'],
        neutralBefore:true,triggerOwner:'Amber',start:[20,22],end:[21,21],tick:90,
    };
    expect(playIndependentSpawnOracle()).toEqual(expected);
    expect(playFixedSpawnPlan(authoredSpawn(),authoredGeneratedMap())).toEqual(expected);
    expect(playFixedSpawnPlan(authoredSpawn(true),authoredGeneratedMap())).toEqual(expected);
});

test('fixed-start CLI compares explicit peers and rejects altered or inconclusive plans without exposing player names',async()=>{
    const root=await mkdtemp(join(tmpdir(),'ra2-fixed-spawn-'));
    try {
        const input=[authoredSpawn(),authoredGeneratedMap(),authoredSpawn(true),authoredGeneratedMap()];
        const paths=input.map((_,i)=>join(root,String(i)+'.ini'));
        await Promise.all(input.map((v,i)=>writeFile(paths[i],v)));
        const run=async()=>{
            const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,
                'fixed-spawn-compare',...paths],{stdout:'pipe',stderr:'pipe'});
            return {code:await p.exited,out:await new Response(p.stdout).text(),err:await new Response(p.stderr).text()};
        };
        const yes=await run();
        expect(yes.code).toBe(0);
        expect(JSON.parse(yes.out)).toMatchObject({compared:3,firstDifference:null,stackedCells:false});
        expect(yes.out).not.toContain('Amber');
        await writeFile(paths[3],input[3].replace('5=23029','5=23028'));
        const no=await run();
        expect(no.code).toBe(1);expect(JSON.parse(no.out).firstDifference).toEqual({multi:1});
        await writeFile(paths[2],input[2].replace('Multi1=5','Multi1=-2'));
        const unknown=await run();
        expect(unknown.code).toBe(2);expect(unknown.out).toBe('');expect(unknown.err).toContain('fixed start');
    } finally {await rm(root,{recursive:true,force:true});}
},15000);
