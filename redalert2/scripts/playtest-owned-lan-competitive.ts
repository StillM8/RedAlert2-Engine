/** Private opt-in actual stock two-human LAN ground combat test only.
 * All orders use the ordinary ActionsApi on each real local human. Read-only
 * QA receipts never create units, edit HP, reveal fog, force ticks, command
 * hidden target IDs, use a fake peer, surrender, or force a game result.
 */
import assert from 'node:assert/strict';
import type {Page} from '@playwright/test';
import {ActionType} from '../src/game/action/ActionType';
import {OrderType} from '../src/game/order/OrderType';
import {EventType} from '../src/game/event/EventType';
import {GameStatus} from '../src/game/Game';
import {ZoneType} from '../src/game/gameobject/unit/ZoneType';

type Cell=[number,number];
type Wire={tick:number,playerId:number,actionType:number,data:number[]};
type OwnedUnit={id:number,name:string,cell:Cell,hp:number,maxHP:number,primary?:string,owner?:number,zone:number};
type Live={playerId:number,mcvId:number,initialForce?:OwnedUnit[],shortGame?:boolean};
type Hit={tick:number,sourceId:number,sourcePlayer:number,targetId:number,targetPlayer:number,targetName:string,weapon:string,warhead:string,armor:number,beforeHP:number,afterHP:number,eventDamage:number};
type Fire={tick:number,sourceId:number,sourcePlayer:number,weapon:string};
type Command={kind:'move'|'attack',playerId:number,tick:number,fromRecord:number,ids:number[],cell:Cell,from?:OwnedUnit[],pathLength?:number,visible?:boolean,
    target?:{id:number,name:string,owner:number,hp:number,maxHP:number,armor:number,visibleCells:number},
    weapons?:{id:number,name:string,damage:number,range:number,warhead:string,versus:number}[],wire?:Wire[]};
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
function enough(deadline:number,minMs=0){return Date.now()+minMs<deadline;}
function remaining(deadline:number,maxMs:number){return Math.max(1,Math.min(maxMs,deadline-Date.now()));}
function pointDistance(a:Cell,b:Cell){return Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]);}
const visibleResultLabel='reciprocal-ordinary-visible-ground-combat';
function exactCommand(rows:Wire[],c:Command):Wire[]|undefined{
    const selected=rows.filter(r=>r.playerId===c.playerId&&r.tick>=c.tick&&r.actionType===ActionType.SelectUnits&&r.data.length===4*c.ids.length);
    for(const s of selected){
        const v=new DataView(Uint8Array.from(s.data).buffer);
        if(!c.ids.every((id,i)=>v.getUint32(4*i,true)===id))continue;
        const command=rows.find(r=>{
            if(r.playerId!==c.playerId||r.tick!==s.tick||r.actionType!==ActionType.OrderUnits||r.data.length<6||
                r.data[0]!== (c.kind==='move'?OrderType.Move:OrderType.Attack))return false;
            const d=new DataView(Uint8Array.from(r.data).buffer);
            if(c.kind==='move')return d.getUint16(2,true)===c.cell[0]&&d.getUint16(4,true)===c.cell[1]&&r.data[1]===2&&r.data.length===6;
            // Canonical object-target attack is version >=4, with nonqueued
            // order and exact selected visible object's uint32 ID.
            return r.data[1]>=4&&r.data.length>=11&&r.data[6]===0&&d.getUint32(7,true)===c.target?.id;
        });
        if(command)return [s,command];
    }
}
/** Stable read-only witness on each independent genuine simulation. The
 * command selection code below never uses this QA trace to discover hidden
 * target IDs; it only chooses from that local human's actual visible units. */
async function installObserver(page:Page,playerIds:number[]){
    await page.evaluate(({playerIds,fire,damage,destroy})=>{
        const w=window as any,d=w.__ra2debug,g=d.game,replay=d.gameScreen.replay;
        const human=(p:any)=>p&&!p.isAi&&!p.isNeutral&&playerIds.includes(g.getPlayerNumber(p));
        const live=(o:any)=>o?.isSpawned&&!o.isDestroyed&&!o.isDisposed;
        const id=(p:any)=>g.getPlayerNumber(p);
        const box:any={fires:[],hits:[],destroyed:[],terminal:null,overflow:false};
        const put=(rows:any[],value:any)=>{if(rows.length<4096)rows.push(value);else box.overflow=true;};
        const history=()=>({actions:replay.actionRecords.map((r:any)=>({tick:r.tick,playerId:r.playerId,actionType:r.actionType,data:[...r.data]})),
            checkpoints:replay.hashCheckpoints.map((c:any)=>({tick:c.tick,hash:c.hash}))});
        const houses=()=>g.getNonNeutralPlayers().filter(human).map((p:any)=>({playerId:id(p),defeated:p.defeated,resigned:p.resigned,dropped:p.dropped,observer:p.isObserver,
            assets:p.getOwnedObjects(true).filter(live).map((o:any)=>({id:o.id,name:o.name,hp:o.healthTrait?.getHitPoints()})).sort((a:any,b:any)=>a.id-b.id)})).sort((a:any,b:any)=>a.playerId-b.playerId);
        const subs=[
            g.events.subscribe(fire,(e:any)=>{
                const u=e.gameObject,weapon=e.weapon;
                if(human(u?.owner)&&weapon?.rules?.damage>0)put(box.fires,{tick:g.currentTick,sourceId:u.id,sourcePlayer:id(u.owner),weapon:weapon.rules.name});
            }),
            g.events.subscribe(damage,(e:any)=>{
                const target=e.target,attacker=e.attacker,source=attacker?.obj,owner=attacker?.player,weapon=attacker?.weapon;
                if(!source||!weapon?.rules||!human(owner)||!human(target?.owner)||owner===target.owner||g.alliances.areAllied(owner,target.owner)||e.damageHitPoints<=0)return;
                const max=target.healthTrait.getMaxHitPoints(),beforeHP=Math.round(e.prevHealth*max/100),afterHP=target.healthTrait.getHitPoints();
                if(beforeHP<=afterHP)return;
                put(box.hits,{tick:g.currentTick,sourceId:source.id,sourcePlayer:id(owner),targetId:target.id,targetPlayer:id(target.owner),targetName:target.name,
                    weapon:weapon.rules.name,warhead:weapon.warhead?.rules?.name,armor:target.rules.armor,beforeHP,afterHP,eventDamage:e.damageHitPoints});
            }),
            g.events.subscribe(destroy,(e:any)=>{
                const o=e.target,source=e.attackerInfo?.obj,owner=e.attackerInfo?.player;
                if(human(o?.owner))put(box.destroyed,{tick:g.currentTick,targetId:o.id,targetPlayer:id(o.owner),targetName:o.name,
                    sourceId:source?.id??null,sourcePlayer:human(owner)?id(owner):null,incidental:!!e.incidental});
            })
        ];
        g.onEnd.subscribeOnce(()=>{
            try{box.terminal={eventTick:g.currentTick,status:g.status,terminalHash:g.getHash(),replayEndTick:replay.endTick,localPlayerId:id(d.localPlayer),houses:houses(),...history()};}
            catch(error){box.terminal={error:String(error)};}
        });
        box.dispose=()=>subs.forEach(unsubscribe=>unsubscribe());
        w.__ra2OwnedGroundCompetition=box;
    },{playerIds,fire:EventType.WeaponFire,damage:EventType.InflictDamage,destroy:EventType.ObjectDestroy});
}
async function observed(page:Page){
    return page.evaluate(({ground})=>{
        const w=window as any,box=w.__ra2OwnedGroundCompetition,d=w.__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!box||box.overflow)throw Error('Missing or overflowing bounded actual competitive receipt.');
        if(box.terminal?.error)throw Error(box.terminal.error);
        const own=g&&p?p.getOwnedObjects().filter((o:any)=>o.isSpawned&&!o.isDestroyed&&!o.isDisposed).map((o:any)=>({id:o.id,name:o.name,cell:[o.tile.rx,o.tile.ry],hp:o.healthTrait?.getHitPoints(),
            primary:o.primaryWeapon?.rules?.name,idle:!!o.unitOrderTrait?.isIdle(),armed:!!(o.attackTrait&&o.moveTrait&&!o.moveTrait.isDisabled()&&o.zone===ground&&!o.rules.naval&&o.primaryWeapon?.rules?.damage>0)})):[];
        const replay=d?.gameScreen?.replay;
        return {tick:g?.currentTick??box.terminal?.eventTick,localPlayerId:p&&g?g.getPlayerNumber(p):box.terminal?.localPlayerId,status:g?.status??box.terminal?.status,
            peerCount:d?.lanMatch?.activePeerIds?.length,own,fires:box.fires as Fire[],hits:box.hits as Hit[],destroyed:box.destroyed,
            terminal:box.terminal,actions:replay?replay.actionRecords.map((r:any)=>({tick:r.tick,playerId:r.playerId,actionType:r.actionType,data:[...r.data]})):box.terminal?.actions??[],
            checkpoints:replay?replay.hashCheckpoints.map((c:any)=>({tick:c.tick,hash:c.hash})):box.terminal?.checkpoints??[]};
    },{ground:ZoneType.Ground});
}
async function issueMove(page:Page,requested:Cell,startingIds:number[]):Promise<Command|null>{
    return page.evaluate(async({requested,startingIds,ground,move})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;if(!g||!p||p.defeated)return null;
        const own=p.getOwnedObjects().filter((o:any)=>startingIds.includes(o.id)&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&
            o.moveTrait&&!o.moveTrait.isDisabled()&&o.attackTrait&&o.zone===ground&&!o.rules.naval&&o.primaryWeapon?.rules?.damage>0)
            .sort((a:any,b:any)=>Number(b.name==='MTNK')-Number(a.name==='MTNK')||a.id-b.id);
        if(!own.length)return null;
        const leader=own[0],shroud=g.mapShroudTrait.getPlayerShroud(p);if(!shroud)return null;
        const orderPath='/src/game/order/MoveOrder.ts',{MoveOrder}=await import(orderPath);
        const alive=(o:any)=>o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&o.owner===p&&!o.moveTrait?.isDisabled();
        if((window as any).__ra2debug?.game!==g||!alive(leader)||p.defeated)return null;
        const legal=(o:any,t:any)=>{const order=new MoveOrder(g,g.map,g.unitSelection,false).set(o,g.createTarget(undefined,t));return order.isValid()&&order.isAllowed();};
        // The proposed destination originates only from fixed, publicly
        // selected map start positions. The actual engine's normal static
        // path query is a bounded route preflight, not a hidden target lookup.
        let goal:any,path:any[],tried=0;
        for(let ring=0;ring<=6&&!goal;ring++)for(let dy=-ring;dy<=ring&&!goal;dy++)for(let dx=-ring;dx<=ring&&!goal;dx++){
            if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;
            const t=g.map.tiles.getByMapCoords(requested[0]+dx,requested[1]+dy);
            if(!t||t===leader.tile||!g.map.mapBounds.isWithinBounds(t)||
                g.map.terrain.getPassableSpeed(t,leader.rules.speedType,!!leader.isInfantry(),false)<=0)continue;
            if(++tried>20)return null;
            const candidate=g.map.terrain.computePath(leader.rules.speedType,!!leader.isInfantry(),leader.tile,!!leader.onBridge,t,false,{bestEffort:false,maxExpandedNodes:12000});
            if(candidate.length<2||candidate[0].tile!==t||candidate[candidate.length-1].tile!==leader.tile)continue;
            // An ordinary unit that cannot enter shroud uses the furthest
            // actually allowed visible waypoint on the same real path.
            const end=legal(leader,t)?t:candidate.find((n:any)=>n.tile!==leader.tile&&!n.onBridge&&!shroud.isShrouded(n.tile,0)&&legal(leader,n.tile))?.tile;
            if(!end)continue;goal=end;path=candidate;
        }
        if(!goal||!path)return null;
        const selected=own.filter((o:any)=>alive(o)&&legal(o,goal)).sort((a:any,b:any)=>a.id-b.id);
        if(!selected.length||!selected.includes(leader))return null;
        const ids=selected.map((o:any)=>o.id),from=selected.map((o:any)=>({id:o.id,name:o.name,cell:[o.tile.rx,o.tile.ry],hp:o.healthTrait.getHitPoints(),maxHP:o.healthTrait.getMaxHitPoints(),zone:o.zone}));
        const command={kind:'move' as const,playerId:g.getPlayerNumber(p),tick:g.currentTick,fromRecord:d.gameScreen.replay.actionRecords.length,ids,
            cell:[goal.rx,goal.ry] as [number,number],from,pathLength:path.length,visible:!shroud.isShrouded(goal,0)};
        d.actionsApi.orderUnits(ids,move,goal.rx,goal.ry);return command;
    },{requested,startingIds,ground:ZoneType.Ground,move:OrderType.Move});
}
async function issueAttack(page:Page,startingIds:number[],preferTank:boolean,lastTarget?:number):Promise<Command|null>{
    return page.evaluate(async({startingIds,preferTank,ground,attack,lastTarget})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;if(!g||!p||p.defeated)return null;
        const shroud=g.mapShroudTrait.getPlayerShroud(p);if(!shroud)return null;
        const own=p.getOwnedObjects().filter((o:any)=>startingIds.includes(o.id)&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&
            o.moveTrait&&!o.moveTrait.isDisabled()&&o.attackTrait&&o.zone===ground&&!o.rules.naval&&o.primaryWeapon?.rules?.damage>0&&
            (!preferTank||o.name==='MTNK')).sort((a:any,b:any)=>a.id-b.id);
        if(!own.length)return null;
        const visibleCount=(o:any)=>g.map.tileOccupation.calculateTilesForGameObject(o.tile,o).filter((t:any)=>t&&!shroud.isShrouded(t,o.tileElevation??0)).length;
        // Filter before exposing or selecting objects. The operator never
        // supplies an enemy target id or forces detection/visibility.
        const candidates=g.getWorld().getAllObjects().filter((o:any)=>o?.owner&&!o.owner.isAi&&!o.owner.isNeutral&&o.owner!==p&&o.owner.isCombatant?.()&&
            !g.alliances.areAllied(p,o.owner)&&o.isTechno()&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&o.healthTrait?.getHitPoints()>0&&
            !o.cloakableTrait?.isCloaked()&&!o.submergibleTrait?.isSubmerged()&&!o.disguiseTrait?.hasTerrainDisguise()&&visibleCount(o)>0&&
            (o.isBuilding()||o.zone===ground)&&!o.rules.naval&&(!preferTank||o.name==='MTNK'));
        const distance=(a:any)=>Math.min(...own.map((u:any)=>Math.hypot(u.tile.rx-a.tile.rx,u.tile.ry-a.tile.ry)));
        candidates.sort((a:any,b:any)=>Number(!!b.attackTrait)-Number(!!a.attackTrait)||distance(a)-distance(b)||a.id-b.id);
        const orderPath='/src/game/order/AttackOrder.ts',enginePath='/src/engine/Engine.ts';
        const {AttackOrder}=await import(orderPath),{Engine}=await import(enginePath),ini=Engine.getRequiredIni('rules.ini');
        if((window as any).__ra2debug?.game!==g||p.defeated)return null;
        for(const target of candidates){
            if(!target.isSpawned||target.isDestroyed||target.isDisposed||target.healthTrait.getHitPoints()<=0||!target.owner.isCombatant?.()||g.alliances.areAllied(p,target.owner)||!visibleCount(target))continue;
            const tgt=g.createTarget(target,target.tile),armor=target.rules.armor,rawTarget=ini.getSection(target.name);
            const actors:any[]=[],weapons:any[]=[];
            for(const actor of own){
                if(!actor.isSpawned||actor.isDestroyed||actor.isDisposed||actor.owner!==p||actor.moveTrait.isDisabled())continue;
                const order=new AttackOrder(g,{forceAttack:false,noIvanBomb:true}).set(actor,tgt);
                if(!order.isValid()||!order.isAllowed())continue;
                const weapon=actor.attackTrait.selectWeaponVersus(actor,tgt,g,false),wh=weapon?.warhead?.rules;
                if(!weapon?.rules||weapon.rules.damage<=0||weapon.rules.spawner||!wh||!(wh.verses?.get(armor)>0))continue;
                const rawActor=ini.getSection(actor.name),rawWeapon=ini.getSection(weapon.rules.name),rawWarhead=ini.getSection(wh.name);
                const authoredVerses=rawWarhead?.getArray('Verses')[armor];
                if(!rawActor||!rawWeapon||!rawWarhead||!rawTarget||rawActor.getString('Primary')!==weapon.rules.name||
                    rawWeapon.getString('Warhead')!==wh.name||rawWeapon.getNumber('Damage')!==weapon.rules.damage||rawWeapon.getNumber('Range')!==weapon.rules.range||
                    g.rules.armorRegistry.resolve(rawTarget.getString('Armor'))!==armor||target.rules.strength!==rawTarget.getNumber('Strength')||
                    !authoredVerses?.endsWith('%')||Number(authoredVerses.slice(0,-1))/100!==wh.verses.get(armor))continue;
                if(preferTank&&(actor.name!=='MTNK'||target.name!=='MTNK'||weapon.rules.name!=='105mm'))continue;
                actors.push(actor);weapons.push({id:actor.id,name:weapon.rules.name,damage:weapon.rules.damage,range:weapon.rules.range,warhead:wh.name,versus:wh.verses.get(armor)});
            }
            if(!actors.length)continue;
            // Do not continually reset an already active ordinary attack on
            // the very same visible object. A different visible target or
            // an idle surviving force may receive the next real order.
            if(target.id===lastTarget&&actors.some(a=>!a.unitOrderTrait?.isIdle()))return null;
            const visibleCells=visibleCount(target);if(!visibleCells)continue;
            const command={kind:'attack' as const,playerId:g.getPlayerNumber(p),tick:g.currentTick,fromRecord:d.gameScreen.replay.actionRecords.length,ids:actors.map(a=>a.id),
                cell:[target.tile.rx,target.tile.ry] as [number,number],weapons,target:{id:target.id,name:target.name,owner:g.getPlayerNumber(target.owner),
                    hp:target.healthTrait.getHitPoints(),maxHP:target.healthTrait.getMaxHitPoints(),armor,visibleCells}};
            d.actionsApi.orderUnits(command.ids,attack,target.id);return command;
        }
        return null;
    },{startingIds,preferTank,ground:ZoneType.Ground,attack:OrderType.Attack,lastTarget});
}
async function committed(page:Page,command:Command,deadline:number,allowTerminal=false):Promise<Command|null>{
    const until=Date.now()+remaining(deadline,25_000);
    do {
        const state=await observed(page),wire=exactCommand(state.actions.slice(command.fromRecord),command);
        if(wire)return {...command,wire};
        if(state.terminal){if(allowTerminal)return null;break;}
        await pause(250);
    }while(enough(until));
    if(allowTerminal)return null;
    throw Error('Ordinary competitive command did not reach exact replay admission before the bounded wait.');
}
function matchingImpact(state:any,c:Command):Hit|undefined{
    if(!c.wire||!c.target)return undefined;
    const turn=c.wire[1].tick;
    return state.hits.find((h:Hit)=>{
        const w=c.weapons?.find(w=>w.id===h.sourceId&&w.name===h.weapon&&w.warhead===h.warhead);
        return w&&h.tick>=turn&&h.targetId===c.target!.id&&h.targetPlayer===c.target!.owner&&h.armor===c.target!.armor&&
            h.sourcePlayer===c.playerId&&h.beforeHP-h.afterHP===Math.min(h.beforeHP,h.eventDamage)&&h.beforeHP>h.afterHP&&
            state.fires.some((f:Fire)=>f.sourceId===h.sourceId&&f.weapon===h.weapon&&f.sourcePlayer===h.sourcePlayer&&f.tick>=turn&&f.tick<=h.tick);
    });
}
async function getPairedCheckpoint(pages:Page[],afterTick:number,deadline:number){
    const target=Math.max(300,300*Math.ceil((afterTick+1)/300)),until=Date.now()+remaining(deadline,240_000);
    do{
        const rows=await Promise.all(pages.map(observed));
        if(rows.every(r=>r.checkpoints.some((c:any)=>c.tick===target))){
            const at=rows.map(r=>({checkpoints:r.checkpoints.filter((c:any)=>c.tick<=target),actions:r.actions.filter((a:Wire)=>a.tick<target)}));
            assert.deepEqual(at[0],at[1],'Independent normal stock competitive checkpoint / committed records diverged.');
            return {target,...at[0]};
        }
        if(rows.some(r=>r.terminal))return null;
        await pause(500);
    }while(enough(until));
    return null;
}
async function scoreRouteAfterMilitaryEnd(pages:Page[],winnerId:number,live:Live[],deadline:number){
    const scores=await Promise.all(pages.map(async(page,i)=>{
        const isWinner=live[i].playerId===winnerId;
        await page.waitForFunction(isWinner=>{
            const c=(window as any).__ra2debug?.mainMenuController,s=c?.getCurrentScreen();
            return s?.constructor?.name==='ScoreScreen'&&document.querySelectorAll('.score-table tbody tr').length===2&&
                document.querySelector('.score-title .game-result')?.textContent?.trim()===s.strings.get(isWinner?'gui:gameresultvictory':'gui:gameresultdefeat').trim();
        },isWinner,{timeout:remaining(deadline,30_000),polling:200});
        const row=await page.evaluate(({isWinner})=>{
            const d=(window as any).__ra2debug,c=d.mainMenuController,s=c.getCurrentScreen();
            const result=document.querySelector('.score-title .game-result')?.textContent?.trim();
            const expected=s.strings.get(isWinner?'gui:gameresultvictory':'gui:gameresultdefeat').trim();
            return {result,expected,title:s.title,rows:Array.from(document.querySelectorAll('.score-table tbody tr'),r=>({name:r.querySelector('.player-col')?.textContent?.trim(),local:r.classList.contains('local-player'),defeated:r.classList.contains('defeated')}))};
        },{isWinner});
        assert.equal(row.result,row.expected);assert.equal(row.rows.filter(r=>r.local).length,1);assert.equal(row.rows.find(r=>r.local)!.defeated,!isWinner);return row;
    }));
    await Promise.all(pages.map(async page=>{
        await page.evaluate(()=>{
            const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen();
            const label=s.strings.get('GUI:Continue'),button=c.mainMenu.sidebarButtonsRawConfigs.find((b:any)=>b.label===label&&!b.disabled);
            if(!button)throw Error('Normal score Continue unavailable');button.onClick();
        });
        await page.waitForFunction(()=>{
            const d=(window as any).__ra2debug,c=d?.mainMenuController,s=c?.getCurrentScreen();
            if(s?.constructor?.name!=='LanSetupScreen'||d.game||d.gameScreen)return false;
            return !s.roomSession.getSnapshot().isRoomActive&&!s.meshSession.getSnapshot().isInRoom&&s.meshSession.getSnapshot().directPeerCount===0;
        },undefined,{timeout:remaining(deadline,30_000),polling:200});
    }));
    return {scores,returnedToInactiveLan:true};
}
export async function exerciseOwnedGroundCompetition(pages:Page[],live:Live[],deadline:number){
    const players=live.map(r=>r.playerId),initial=live.map(r=>r.initialForce??[]);
    assert.equal(new Set(players).size,2);
    assert(initial.every((force,i)=>force.some(o=>o.id===live[i].mcvId)&&force.some(o=>o.name==='MTNK'&&o.primary==='105mm'&&o.hp===o.maxHP&&o.hp>0)&&force.every(o=>o.owner===players[i]&&o.hp>0&&o.hp===o.maxHP)));
    const roster=(force:OwnedUnit[])=>force.map(o=>[o.name,o.primary??null,o.zone,o.hp,o.maxHP]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
    assert.deepEqual(roster(initial[0]),roster(initial[1]),'Both ordinary same-country starting-force rosters must be equivalent.');
    const ownerStarts=initial.map((f,i)=>f.find(o=>o.id===live[i].mcvId)!.cell as Cell);
    const arms=initial.map((f,i)=>f.filter(o=>o.id!==live[i].mcvId&&o.primary&&o.hp>0).map(o=>o.id));
    assert(arms.every(a=>a.length>0));
    await Promise.all(pages.map(p=>installObserver(p,players)));
    let optionalUnconfirmed=false;
    const commands:Command[][]=[[],[]],record=async(i:number,c:Command|null,optional=false)=>{
        if(!c)return null;const r=await committed(pages[i],c,deadline,optional);
        if(!r){optionalUnconfirmed=true;console.log('Owned LAN competitive optional later command unconfirmed before terminal or bounded wait',JSON.stringify(c));return null;}
        commands[i].push(r);
        console.log('Owned LAN competitive exact ordinary command',JSON.stringify(r));return r;
    };
    const mid:Cell=[Math.round((ownerStarts[0][0]+ownerStarts[1][0])/2),Math.round((ownerStarts[0][1]+ownerStarts[1][1])/2)];
    const meeting=ownerStarts.map(p=>{const dx=p[0]-mid[0],dy=p[1]-mid[1],scale=Math.max(Math.abs(dx),Math.abs(dy),1);
        return [mid[0]+Math.round(2*dx/scale),mid[1]+Math.round(2*dy/scale)] as Cell;});
    console.log('Owned LAN competitive original starting forces and public-map rendezvous',JSON.stringify({players,initial,ownerStarts,meeting}));
    const moves=await Promise.all(pages.map(async(p,i)=>record(i,await issueMove(p,meeting[i],arms[i]))));
    assert(moves.every(Boolean),'A real traversable ordinary approach must exist for both actual starting forces.');
    // While they approach, independently issue an ordinary Grizzly attack
    // only when that local human can actually see an eligible opposing tank.
    const firstDeadline=Date.now()+remaining(deadline-90_000,300_000),lastAttempt=[0,0],lastScout=[Date.now(),Date.now()];
    const impacts:(Hit|undefined)[]=[undefined,undefined],travelled=[false,false];
    let rows=await Promise.all(pages.map(observed));
    while(enough(firstDeadline,1_000)&&!rows.some(r=>r.terminal)){
        for(let i=0;i<2;i++){
            const moved=moves[i]!;
            travelled[i] ||= moved.from!.some(old=>rows[i].own.some((u:any)=>u.id===old.id&&u.hp>0&&pointDistance(old.cell,u.cell as Cell)>=2));
            impacts[i] ??= commands[i].filter(c=>c.kind==='attack').map(c=>matchingImpact(rows[i],c)).find(Boolean);
        }
        if(travelled.every(Boolean)&&impacts.every(Boolean))break;
        await Promise.all(pages.map(async(p,i)=>{
            if(impacts[i]||!travelled[i]||Date.now()-lastAttempt[i]<1_500)return;
            lastAttempt[i]=Date.now();const last=commands[i].filter(c=>c.kind==='attack').at(-1);
            const c=await issueAttack(p,arms[i],true,last?.target?.id);
            if(c){await record(i,c);return;}
            // If the original meeting approach has genuinely finished without
            // visible contact, scout onward toward the other public approach.
            // Never read a hidden target position or restart an active route.
            const armed=rows[i].own.filter((u:any)=>u.armed);
            if(Date.now()-lastScout[i]>30_000&&armed.length&&armed.every((u:any)=>u.idle)){
                lastScout[i]=Date.now();await record(i,await issueMove(p,meeting[1-i],arms[i]));
            }
        }));
        await pause(500);rows=await Promise.all(pages.map(observed));
    }
    for(let i=0;i<2;i++){
        const moved=moves[i]!;
        travelled[i] ||= moved.from!.some(old=>rows[i].own.some((u:any)=>u.id===old.id&&u.hp>0&&pointDistance(old.cell,u.cell as Cell)>=2));
        impacts[i] ??= commands[i].filter(c=>c.kind==='attack').map(c=>matchingImpact(rows[i],c)).find(Boolean);
    }
    console.log('Owned LAN competitive initial combat evidence',JSON.stringify({travelled,impacts,commands,observedHits:rows.map(r=>r.hits),terminal:rows.map(r=>r.terminal)}));
    assert(travelled.every(Boolean),'Both real players must physically move an ordinary owned initial combat unit.');
    assert(impacts.every(Boolean),'Both real players must issue a visible ordinary Grizzly attack followed by its attributed hostile fire/HP loss.');
    const common=await getPairedCheckpoint(pages,Math.max(...impacts.map(h=>h!.tick)),deadline-45_000);
    assert(common,'No normal shared replay checkpoint after both genuine hostile impacts within bound; preserve partial observations.');
    assert(common.actions.every((r:Wire)=>r.actionType===ActionType.SelectUnits||r.actionType===ActionType.OrderUnits),'Paired combat history must not contain an unrelated drop, resign, observe or debug action.');
    assert(players.every(id=>common.actions.some((a:Wire)=>a.playerId===id&&a.actionType===ActionType.OrderUnits&&a.data[0]===OrderType.Move)&&common.actions.some((a:Wire)=>a.playerId===id&&a.actionType===ActionType.OrderUnits&&a.data[0]===OrderType.Attack)));
    const traces=await Promise.all(pages.map(observed));
    for(const hit of impacts){
        assert(traces.every(r=>r.hits.some((h:Hit)=>JSON.stringify(h)===JSON.stringify(hit))),'Both independent engines must observe the same reciprocal hostile HP impact.');
        assert(traces.every(r=>r.fires.some((f:Fire)=>f.sourceId===hit!.sourceId&&f.weapon===hit!.weapon&&f.tick<=hit!.tick)));
    }
    console.log('Owned LAN competitive verified reciprocal impact and common checkpoint',JSON.stringify({impacts,common}));
    // Optional further ordinary combat within the remaining budget. If an
    // actor's visible enemy is gone, move toward the other publicly selected
    // original start; never select a hidden enemy object or force victory.
    // Reserve time for the actual result screen + bounded normal cleanup.
    const militaryDeadline=deadline-35_000,lastOrder=[0,0];
    let terminal:any;
    while(enough(militaryDeadline,2000)&&!optionalUnconfirmed){
        rows=await Promise.all(pages.map(observed));
        if(rows.some(r=>r.terminal)){
            if(rows.every(r=>r.terminal)){terminal=rows;break;}
            await pause(400);continue;
        }
        if(rows.every(r=>!r.own.some((o:any)=>o.armed)))break; // no remaining fighting units
        await Promise.all(pages.map(async(p,i)=>{
            if(!rows[i].own.some((u:any)=>u.armed)||Date.now()-lastOrder[i]<18_000)return;
            lastOrder[i]=Date.now();
            const previous=commands[i].filter(c=>c.kind==='attack').at(-1);
            const attack=await issueAttack(p,arms[i],false,previous?.target?.id);
            if(attack){await record(i,attack,true);return;}
            // Do not repeatedly cancel a group travelling to an already
            // chosen explicit destination. Retry only every 18s, and only
            // when own remaining units are not already near the known start.
            const armed=rows[i].own.filter((u:any)=>u.armed);
            if(armed.length&&armed.every((u:any)=>u.idle)&&armed.some((u:any)=>pointDistance(u.cell as Cell,ownerStarts[1-i])>8)){
                await record(i,await issueMove(p,ownerStarts[1-i],arms[i]),true);
            }
        }));
        await pause(750);
    }
    rows=await Promise.all(pages.map(observed));if(!terminal&&rows.every(r=>r.terminal))terminal=rows;
    let outcome:any={kind:'no-military-terminal-within-bound',completed:false,optionalUnconfirmed};
    if(terminal){
        const [{localPlayerId:_,...a},{localPlayerId:__,...b}]=terminal.map((r:any)=>r.terminal);
        assert.deepEqual(a,b,'Actual terminal independent worlds/replay must agree.');
        assert.equal(a.status,GameStatus.Ended);assert.equal(a.replayEndTick,a.eventTick);
        assert.deepEqual(a.checkpoints.slice(0,common.checkpoints.length),common.checkpoints);
        assert.deepEqual(a.actions.filter((r:Wire)=>r.tick<common.target),common.actions);
        assert(!a.actions.some((r:Wire)=>[ActionType.ObserveGame,ActionType.ResignGame,ActionType.DropPlayer,ActionType.DebugCommand].includes(r.actionType)),'No observe, resign, drop, or debug-induced outcome may masquerade as competitive military victory.');
        const won=a.houses.filter((h:any)=>!h.defeated&&!h.resigned&&!h.dropped&&h.assets.length);
        const lost=a.houses.filter((h:any)=>h.defeated&&!h.resigned&&!h.dropped&&h.assets.length===0);
        console.log('Owned LAN competitive actual terminal worlds',JSON.stringify({terminal:a,destroyed:rows.map(r=>r.destroyed)}));
        if(won.length===1&&lost.length===1){
            const losingMcv=live.find(p=>p.playerId===lost[0].playerId)!.mcvId;
            // A real hostile ordinary lethal HP event for the original MCV
            // (not sale, surrender, drop or a hidden fabricated destruction).
            const lethal=rows[0].hits.find((h:Hit)=>h.targetId===losingMcv&&h.targetPlayer===lost[0].playerId&&h.sourcePlayer===won[0].playerId&&h.beforeHP>0&&h.afterHP===0);
            assert(lethal&&rows[1].hits.some((h:Hit)=>JSON.stringify(h)===JSON.stringify(lethal)),'Natural military terminal outcome lacks matched actual hostile lethal MCV impact.');
            const screens=await scoreRouteAfterMilitaryEnd(pages,won[0].playerId,live,deadline);
            outcome={kind:'actual-ordinary-military-victory',completed:true,winnerId:won[0].playerId,loserId:lost[0].playerId,lethalMcvImpact:lethal,terminal:a,...screens};
        }else outcome={kind:'actual-terminal-but-no-single-military-winner',completed:false,terminal:a};
    }
    console.log('Owned LAN competitive bounded final result',JSON.stringify({outcome,commands,lastTicks:rows.map(r=>r.tick),actualDestroyed:rows.map(r=>r.destroyed)}));
    return {competitive:{qualification:visibleResultLabel,initialForces:initial,publicStartCells:ownerStarts,meeting,moved:travelled,commands,impacts,commonCheckpoint:common,outcome}};
}
