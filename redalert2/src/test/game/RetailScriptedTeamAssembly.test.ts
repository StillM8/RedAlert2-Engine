import {describe, expect, test} from 'bun:test';
import {IniFile} from '@/data/IniFile';
import {boardReinforcementCargo, scriptedTaskForceMembers, teamScriptSteps} from '@/game/trigger/TeamReference';
import {TeamActionExecutor} from '@/game/trigger/executor/TeamActionExecutor';

function fixture(){
    const config = new IniFile({
        TeamTypes: {'0':'package'},
        package: {House:'Civil', Group:'-1', TaskForce:'squad', Script:'0'},
        TaskForces: {'0':'squad'}, squad:{'0':'1,BUS','1':'1,HELPER'},
        ScriptTypes:{'0':'instructions'},
        instructions:{Name:'Test delivery','2':'39,7','0':'3,6','1':'8,1'},
    });
    const owner={name:'Civil'}, other={name:'Still neutral'};
    const bus:any={name:'BUS',id:5,isSpawned:true,owner},helper={name:'HELPER',id:2,isSpawned:true,owner};
    bus.transportTrait={units:[],getMaxCapacity:()=>1,unitFitsInside:()=>bus.transportTrait.units.length===0};
    const extra={...helper,id:12}, enemy={...helper,owner:other,id:1};
    const team={id:'package',section:config.getSection('package')!};
    const started:any[]=[];
    const context:any={map:{mapFile:config},getAllPlayers:()=>[owner,other],
        world:{getAllObjects:()=>[enemy,extra,bus,helper]},
        teamRuntime:{getTeamForObject:()=>undefined,startScript:(_:any,t:any,m:any[])=>{started.push([t.id,m.map(u=>u.id)]);return true;},
            recruit:()=>{throw Error('Unexpected fallback recruitment');}},
        limboObject:(o:any,v:any)=>{o.isSpawned=false;o.limboData=v;}};
    return {config,owner,bus,helper,extra,enemy,team,context,started};
}
describe('authored campaign team delivery',()=>{
    test('resolves ScriptTypes list id; executes numeric lines, not text or declaration order',()=>{
        const {config,context,team}=fixture();
        expect(teamScriptSteps(context,team)).toEqual([{action:3,argument:6},{action:8,argument:1},{action:39,argument:7}]);
        config.getSection('instructions')!.set('1','broken,1');
        expect(teamScriptSteps(context,team)).toEqual([]);
    });
    test('scripted CreateTeam recruits the permitted force, never creates or steals units',()=>{
        const {context,team,owner,bus,helper,started}=fixture();
        expect(scriptedTaskForceMembers(context,team,owner)).toEqual([bus,helper]);
        new TeamActionExecutor({params:['0','package']},{houseName:'Civil'},false).execute(context);
        expect(started).toEqual([['package',[5,2]]]);
        context.teamRuntime.getTeamForObject=(id:number)=>id===5?'different':undefined;
        expect(scriptedTaskForceMembers(context,team,owner)).toEqual([]);
        new TeamActionExecutor({params:['0','package']},{houseName:'Civil'},false).execute(context);
        expect(started.length).toBe(1);
    });
    test('an unsupported program leaves pre-existing recruitment intact even when its task force is unavailable',()=>{
        const {context,team,config,owner}=fixture();
        config.getSection('instructions')!.set('1','99,0');
        context.world.getAllObjects=()=>[];
        expect(scriptedTaskForceMembers(context,team,owner)).toBeUndefined();
        let recruited=false;
        context.teamRuntime.recruit=()=>{recruited=true;};
        new TeamActionExecutor({params:['0','package']},{houseName:'Civil'},false).execute(context);
        expect(recruited).toBe(true);
    });
    test('only cargo that fits is limboed, and an explicit boarding order is not pre-empted',()=>{
        const {context,team,config,bus,helper,extra}=fixture();
        config.getSection('instructions')!.set('0','14,0');
        boardReinforcementCargo(context,team,[bus,helper,extra]);
        expect(bus.transportTrait.units).toEqual([]);
        config.getSection('instructions')!.set('0','3,4');
        boardReinforcementCargo(context,team,[bus,helper,extra]);
        expect(bus.transportTrait.units).toEqual([helper]);
        expect(helper.isSpawned).toBe(false);
        expect(extra.isSpawned).toBe(true);
    });
});
