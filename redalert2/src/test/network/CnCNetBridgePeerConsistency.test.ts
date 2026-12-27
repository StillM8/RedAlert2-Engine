import { expect,test } from 'bun:test';
import { createSocket,type Socket } from 'node:dgram';
import { once } from 'node:events';
import { compareCnCNetLaunches,readLocalLaunchFile,inspectCnCNetLaunch } from '../../network/cncnet/CnCNetLaunchCheck';
import { localBridgePlan,writeBridgeGameData,readBridgeGameData } from '../../network/cncnet/CnCNetGameDatagram';

type Seat={name:string;side:number;color:number;id:number};
const seats:Seat[]=[
    {name:'Indigo',side:1,color:1,id:48000},
    {name:'Gold',side:3,color:4,id:47999},
    {name:'Violet',side:2,color:6,id:47998},
];
// Authored v3 roster, exactly the pinned 48000-index scheme. Neither
// the player labels nor the opaque later datagram are from real players.
function view(local:Seat,others:Seat[],socketPort:number,host:boolean,ip='127.0.0.1') {
    const fields=(p:Seat)=>'Name='+p.name+'\nSide='+p.side+'\nColor='+p.color+'\nIsSpectator=false\nPort='+p.id+'\n';
    return '[Settings]\n'+fields(local)+'PlayerCount='+(others.length+1)+'\nScenario=spawnmap.ini\nUIMapName=Relay Fixture\nUIGameMode=Battle\nAIPlayers=0\nSeed=104\nFrameSendRate=3\nProtocol=2\nGameID=9701\nHost='+host+'\nMapSHA1='+'2'.repeat(40)+'\nBroadcastedGameOptionValues=1;0;0\n[Tunnel]\nIp='+ip+'\nPort='+socketPort+'\n'+
        others.map((p,i)=>'[Other'+(i+1)+']\n'+fields(p)+'Ip=0.0.0.0\n').join('');
}
const A=()=>inspectCnCNetLaunch(view(seats[0],[seats[1],seats[2]],51001,true));
const B=()=>inspectCnCNetLaunch(view(seats[2],[seats[1],seats[0]],52002,false));
const label='local bridge game-facing player IDs';
test('actual local files compare stable IDs by player identity, independent of local socket and Other order',async()=>{
    const a=await readLocalLaunchFile(new File([view(seats[0],[seats[1],seats[2]],51001,true)],'spawn.ini'));
    const b=await readLocalLaunchFile(new File([view(seats[2],[seats[0],seats[1]],52002,false)],'spawn.ini'));
    expect(a.session.tunnel?.port).not.toBe(b.session.tunnel?.port);
    expect(compareCnCNetLaunches(a,b)).toEqual({differences:[],unchecked:[]});
    for(const wrong of [
        view({...seats[2],id:47997},[seats[1],seats[0]],52002,false),
        view(seats[2],[{...seats[1],id:47997},seats[0]],52002,false),
        view(seats[2],[{...seats[1],id:48000},{...seats[0],id:47999}],52002,false),
    ]){
        const r=compareCnCNetLaunches(a,inspectCnCNetLaunch(wrong));
        expect(r.differences).toEqual([label]);expect(r.unchecked).toEqual([]);
    }
});
test('one unsupported bridge profile or ambiguous/missing IDs cannot be called compared; recordings stay transport-neutral',()=>{
    const a=A();
    const bad=[
        view(seats[2],[seats[1],seats[0]],52002,false,'192.0.2.1'),
        view(seats[2],[seats[1],seats[0]],52002,false).replace('Port=48000',''),
        view(seats[2],[{...seats[1],id:48000},seats[0]],52002,false),
    ];
    for(const wrong of bad) {
        const b=inspectCnCNetLaunch(wrong);
        const r=compareCnCNetLaunches(a,b);
        expect(r.differences).toEqual([]);expect(r.unchecked).toContain(label);
        expect(compareCnCNetLaunches(a,b,'recordings')).toEqual({differences:[],unchecked:[]});
    }
    const legacyA=inspectCnCNetLaunch(view(seats[0],[seats[1],seats[2]],51001,true,'192.0.2.2'));
    const legacyB=inspectCnCNetLaunch(view({...seats[2],id:47997},[seats[1],seats[0]],52002,false,'198.51.100.3'));
    expect(compareCnCNetLaunches(legacyA,legacyB)).toEqual({differences:[],unchecked:[label]});
    expect(compareCnCNetLaunches(A(),B())).toEqual({differences:[],unchecked:[]});
});
test('actual isolated loopback UDP: agreeing declared ids deliver opaque bytes both ways; mismatch drops both ways',async()=>{
    const sockets:Socket[]=[];
    async function bind(){
        const s=createSocket('udp4');sockets.push(s);
        const ready=once(s,'listening');s.bind(0,'127.0.0.1');await ready;return s;
    }
    try{
        const sa=await bind(),sb=await bind();
        const launchA=inspectCnCNetLaunch(view(seats[0],[seats[1]],sa.address().port,true));
        const launchB=inspectCnCNetLaunch(view(seats[1],[seats[0]],sb.address().port,false));
        const mismatch=inspectCnCNetLaunch(view({...seats[1],id:47996},[seats[0]],sb.address().port,false));
        const a=localBridgePlan(launchA)!,b=localBridgePlan(launchB)!,bad=localBridgePlan(mismatch)!;
        expect(compareCnCNetLaunches(launchA,launchB).differences).toEqual([]);
        // Send only to sockets opened within this test, never a file-provided host.
        async function exchange(from:Socket,to:Socket,packet:Uint8Array){
            const received=once(to,'message',{signal:AbortSignal.timeout(2500)});
            from.send(packet,to.address().port,'127.0.0.1');
            const [bytes,remote]=await received;
            expect(remote.address).toBe('127.0.0.1');expect(remote.port).toBe(from.address().port);
            return bytes as Buffer;
        }
        const payload=Uint8Array.from([0x71,0x22,0xff]);
        const outgoing=writeBridgeGameData(a,'Gold',payload);
        expect([...outgoing]).toEqual([0xbb,0x80,0xbb,0x7f,0x71,0x22,0xff]);
        expect(readBridgeGameData(b,await exchange(sa,sb,outgoing))).toEqual({peer:'Indigo',payload});
        expect(readBridgeGameData(a,await exchange(sb,sa,writeBridgeGameData(b,'Indigo',payload)))).toEqual({peer:'Gold',payload});
        expect(readBridgeGameData(bad,await exchange(sa,sb,outgoing))).toBeUndefined();
        expect(readBridgeGameData(a,await exchange(sb,sa,writeBridgeGameData(bad,'Indigo',payload)))).toBeUndefined();
        expect(compareCnCNetLaunches(launchA,mismatch).differences).toEqual([label]);
    }finally{for(const s of sockets)s.close();}
});
