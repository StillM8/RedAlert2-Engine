import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseLanRelayCode, formatLanRelayCode, LAN_RELAY_MAX_FRAME, LAN_RELAY_AUTH_VERSION, LAN_RELAY_BUILD_MISMATCH, isLanRelayBuildId } from "../../../scripts/lan-relay-protocol";
import { startLanRelay, resolveRelayBuildId } from "../../../scripts/lan-relay";

const expectedNameConflict="This player name is already in use in the room. Choose a different Player Name and reconnect.";
const source="1".repeat(40),buildId=`portable:${source}`,otherBuildId=`portable:${"2".repeat(40)}`;
const wait=async (fn:()=>boolean) => {
    const until=Date.now()+2500;
    while(!fn()&&Date.now()<until)await new Promise(r=>setTimeout(r,5));
    if(!fn())throw Error("Timed out waiting for relay event");
};
function peer(url:string,origin="http://127.0.0.1:4000") {
    const socket=new WebSocket(url,{headers:{Origin:origin}} as any),messages:any[]=[];
    let open=false,closed=false,failed=false,closeCode=0,closeReason="";
    socket.onopen=()=>open=true; socket.onerror=()=>failed=true;
    socket.onclose=e=>{closed=true;closeCode=e.code;closeReason=e.reason;};
    socket.onmessage=e=>messages.push(JSON.parse(String(e.data)));
    return {socket,messages,get open(){return open;},get closed(){return closed;},get failed(){return failed;},get closeCode(){return closeCode;},get closeReason(){return closeReason;},
        async auth(code:string,id:string,name=id,auth:Record<string,unknown>={}){await wait(()=>open);const c=parseLanRelayCode(code);socket.send(JSON.stringify({type:"auth",version:LAN_RELAY_AUTH_VERSION,buildId,role:c.role,token:c.token,self:{id,name},...auth}));},
        send(msg:any){socket.send(JSON.stringify(msg));}};
}

test("local code rejects public, wildcard, ambiguous or noncanonical addresses and malformed tokens",()=>{
    const token="0".repeat(32);
    for(const address of ["0.0.0.0","1.1.1.1","8.8.8.8","172.32.0.1","127.0.0.2","169.254.0.1","192.168.1.256","010.0.0.1","localhost","192.168.1.0","192.168.1.255","[::1]"]){
        expect(()=>parseLanRelayCode(formatLanRelayCode({role:"guest",address,port:4001,token}))).toThrow();
    }
    for(const address of ["127.0.0.1","10.0.1.1","172.16.0.1","172.31.0.1","192.168.1.1"]){
        expect(parseLanRelayCode(formatLanRelayCode({role:"guest",address,port:4001,token})).address).toBe(address);
    }
    expect(()=>parseLanRelayCode("RA2-LAN-1:guest:127.0.0.1:4001:no")).toThrow();
    expect(()=>startLanRelay({buildId,listen:"0.0.0.0",port:0})).toThrow();
    expect(()=>startLanRelay({buildId,listen:"127.0.0.1",port:0,origins:["https://example.com"]})).toThrow();
    for(const id of [null,undefined,"development","portable:short",`portable:${"A".repeat(40)}`]) {
        expect(isLanRelayBuildId(id)).toBe(false);
        expect(()=>startLanRelay({buildId:id as string,listen:"127.0.0.1",port:0})).toThrow();
    }
});
test("packaged CLI uses adjacent manifest identity, never falls back to development for an invalid package",()=>{
    const dir=mkdtempSync(join(tmpdir(),"ra2-lan-manifest-")),path=join(dir,"PROTOTYPE.json"),url=pathToFileURL(path);
    try {
        expect(()=>resolveRelayBuildId(url)).toThrow("Missing PROTOTYPE.json");
        expect(()=>resolveRelayBuildId(url,"short")).toThrow();
        expect(resolveRelayBuildId(url,source)).toBe(`development:${source}`);
        for(const manifest of [null,{schema:0,source_sha:source,engine_only:true,lan_relay_included:true},
            {schema:1,source_sha:source,engine_only:true,lan_relay_included:false},
            {schema:1,source_sha:31,engine_only:true,lan_relay_included:true}]){
            writeFileSync(path,JSON.stringify(manifest));
            expect(()=>resolveRelayBuildId(url)).toThrow("Invalid LAN prototype manifest");
            expect(()=>resolveRelayBuildId(url,source)).toThrow("cannot run in development mode");
        }
        writeFileSync(path,JSON.stringify({schema:1,source_sha:source,engine_only:true,lan_relay_included:true}));
        expect(resolveRelayBuildId(url)).toBe(buildId);
        expect(()=>resolveRelayBuildId(url,source)).toThrow("cannot run in development mode");
    }finally{rmSync(dir,{recursive:true,force:true});}
});
test("exact build authentication rejects missing, foreign, older, and development IDs before roster admission",async()=>{
    const relay=startLanRelay({buildId,listen:"127.0.0.1",port:0}),url=`ws://127.0.0.1:${relay.server.port}/lan`;
    const all:ReturnType<typeof peer>[]=[];const add=()=>{const p=peer(url);all.push(p);return p;};
    const variants=[{buildId:undefined},{buildId:otherBuildId},{buildId:`development:${source}`},{version:1},{buildId:null}];
    async function reject(code:string,i:number){const p=add();await p.auth(code,`wrong-${i}`,`Wrong ${i}`,variants[i]);
        await wait(()=>p.closed);expect(p.closeCode).toBe(1008);expect(p.closeReason).toBe(LAN_RELAY_BUILD_MISMATCH);expect(p.messages).toEqual([]);}
    try {
        for(let i=0;i<variants.length;i++) await reject(relay.hostCode,i);
        const host=add();await host.auth(relay.hostCode,"host");await wait(()=>host.messages.some(m=>m.type==="welcome"));
        expect(host.messages[0]).toMatchObject({version:LAN_RELAY_AUTH_VERSION,buildId,members:[{id:"host",name:"host"}]});
        for(let i=0;i<variants.length;i++)await reject(relay.guestCode,i);
        expect(host.messages).toHaveLength(1);
        const guest=add();await guest.auth(relay.guestCode,"guest");await wait(()=>guest.messages.some(m=>m.type==="welcome")&&host.messages.some(m=>m.type==="members"));
        expect(guest.messages[0]).toMatchObject({version:LAN_RELAY_AUTH_VERSION,buildId});
        expect(host.messages.at(-1).members.map((x:any)=>x.id)).toEqual(["host","guest"]);
    }finally{all.forEach(p=>p.socket.close());relay.close();}
},10000);
test("real relay denies foreign Origin, guest before host, invalid/duplicate tokens, host spoof and late join; authenticates and routes messages",async()=>{
    const relay=startLanRelay({buildId,listen:"127.0.0.1",port:0});
    const url=`ws://127.0.0.1:${relay.server.port}/lan`,peers:ReturnType<typeof peer>[]=[];
    const newPeer=(origin?:string)=>{const p=peer(url,origin);peers.push(p);return p;};
    try{
        const forbidden=newPeer("http://example.com");await wait(()=>forbidden.closed||forbidden.failed);
        expect(forbidden.open).toBe(false);
        const early=newPeer();await early.auth(relay.guestCode,"early");await wait(()=>early.closed);expect(early.messages).toEqual([]);
        const host=newPeer();await host.auth(relay.hostCode,"host","Blue");await wait(()=>host.messages.some(m=>m.type==="welcome"));
        const hostWelcome=host.messages[0];expect(hostWelcome.hostId).toBe("host");
        const invalid=newPeer(),bad=parseLanRelayCode(relay.guestCode);bad.token="0".repeat(32);
        await invalid.auth(formatLanRelayCode(bad),"invalid");await wait(()=>invalid.closed);expect(invalid.messages).toEqual([]);
        const duplicate=newPeer();await duplicate.auth(relay.guestCode,"host");await wait(()=>duplicate.closed);
        const guest=newPeer();await guest.auth(relay.guestCode,"guest","Amber");
        await wait(()=>guest.messages.some(m=>m.type==="welcome")&&host.messages.some(m=>m.type==="members"&&m.members.length===2));
        expect(guest.messages[0].roomId).toBe(hostWelcome.roomId);
        guest.send({type:"chat",text:"hello",from:{id:"host",name:"Blue"}});
        await wait(()=>host.messages.some(m=>m.type==="chat"));expect(host.messages.find(m=>m.type==="chat").from).toEqual({id:"guest",name:"Amber"});
        guest.send({type:"app",to:"host",from:{id:"host",name:"Blue"},payload:{type:"ready",peerId:"guest",ready:true}});
        await wait(()=>host.messages.some(m=>m.type==="app"));
        expect(host.messages.find(m=>m.type==="app")).toMatchObject({from:{id:"guest",name:"Amber"},payload:{type:"ready",peerId:"guest",ready:true}});
        const spoof=newPeer();await spoof.auth(relay.guestCode,"spoof");await wait(()=>spoof.messages.some(m=>m.type==="welcome"));
        spoof.send({type:"app",payload:{type:"state-sync",state:{hostPeerId:"spoof"}}});await wait(()=>spoof.closed);
        expect(guest.messages.some(m=>m.type==="app"&&m.payload.type==="state-sync")).toBe(false);
        host.send({type:"app",payload:{type:"start-game"}});await wait(()=>guest.messages.some(m=>m.type==="app"&&m.payload.type==="start-game"));
        const late=newPeer();await late.auth(relay.guestCode,"late");await wait(()=>late.closed);expect(late.messages).toEqual([]);
        host.socket.close();await wait(()=>guest.closed);expect(guest.closeCode).toBe(1000);
        const after=newPeer();await wait(()=>after.failed||after.closed);expect(after.open).toBe(false);
    }finally{peers.forEach(p=>p.socket.close());relay.close();}
},10000);
test("relay closes oversized input and removes a disconnected guest from the authenticated roster",async()=>{
    const relay=startLanRelay({buildId,listen:"127.0.0.1",port:0}),url=`ws://127.0.0.1:${relay.server.port}/lan`;
    const host=peer(url),g=peer(url);
    try{
        await host.auth(relay.hostCode,"host");await wait(()=>host.messages.length>0);
        await g.auth(relay.guestCode,"guest");await wait(()=>g.messages.length>0&&host.messages.some(m=>m.type==="members"&&m.members.length===2));
        g.send({type:"chat",text:"x".repeat(LAN_RELAY_MAX_FRAME+1)});
        await wait(()=>g.closed&&host.messages.at(-1)?.members?.length===1);
        expect(host.messages.some(m=>m.type==="chat")).toBe(false);
    }finally{host.socket.close();g.socket.close();relay.close();}
},10000);
test("relay admits at most nine authenticated members and will not accept a second host",async()=>{
    const relay=startLanRelay({buildId,listen:"127.0.0.1",port:0}),url=`ws://127.0.0.1:${relay.server.port}/lan`;
    const all:ReturnType<typeof peer>[]=[];
    const add=()=>{const p=peer(url);all.push(p);return p;};
    try{
        const host=add();await host.auth(relay.hostCode,"host");await wait(()=>host.messages.length>0);
        const second=add();await second.auth(relay.hostCode,"second-host");await wait(()=>second.closed);
        for(let i=0;i<8;i++){
            const g=add();await g.auth(relay.guestCode,"g-"+i);await wait(()=>g.messages.some(m=>m.type==="welcome"));
        }
        await wait(()=>host.messages.some(m=>m.type==="members"&&m.members.length===9));
        const excess=add();await excess.auth(relay.guestCode,"excess");await wait(()=>excess.closed);
        expect(excess.messages).toEqual([]);
        expect(host.messages.at(-1).members.length).toBe(9);
    }finally{all.forEach(p=>p.socket.close());relay.close();}
},10000);


test("actual relay reserves distinct exact player names and releases a disconnected guest name",async()=>{
    const relay=startLanRelay({buildId,listen:"127.0.0.1",port:0});
    const url=`ws://127.0.0.1:${relay.server.port}/lan`,all:ReturnType<typeof peer>[]=[];
    const add=()=>{const p=peer(url);all.push(p);return p;};
    const roster=(p:ReturnType<typeof peer>)=>p.messages.filter(m=>m.type==="welcome"||m.type==="members").at(-1)?.members;
    try{
        const host=add();await host.auth(relay.hostCode,"host","Blue");await wait(()=>!!roster(host));
        // Do not reveal name existence to a client with the wrong token.
        const wrong=add(),bad=parseLanRelayCode(relay.guestCode);bad.token="0".repeat(32);
        await wrong.auth(formatLanRelayCode(bad),"wrong","Blue");await wait(()=>wrong.closed);
        expect(wrong.closeReason).not.toBe(expectedNameConflict);
        expect(wrong.messages).toEqual([]);
        const conflict=add();await conflict.auth(relay.guestCode,"guest","Blue");
        await wait(()=>conflict.closed||!!roster(conflict));
        expect(conflict.closed).toBe(true);
        expect(conflict.closeCode).toBe(1008);
        expect(conflict.closeReason).toBe(expectedNameConflict);
        expect(conflict.messages).toEqual([]);
        expect(roster(host)).toEqual([{id:"host",name:"Blue"}]);
        const guest=add();await guest.auth(relay.guestCode,"guest","Amber");
        await wait(()=>roster(host)?.length===2);
        // Existing same-name no-op and distinct exact rename are supported.
        guest.send({type:"name",name:"Amber"});
        guest.send({type:"name",name:"Gold"});
        await wait(()=>roster(host)?.some((m:any)=>m.id==="guest"&&m.name==="Gold"));
        const before=roster(host);expect(before).toEqual([{id:"host",name:"Blue"},{id:"guest",name:"Gold"}]);
        const other=add();await other.auth(relay.guestCode,"other","Gold");
        await wait(()=>other.closed);expect(other.closeReason).toBe(expectedNameConflict);
        // Conflicting in-room rename cannot enter the authoritative roster.
        guest.send({type:"name",name:"Blue"});
        await wait(()=>guest.closed&&roster(host)?.length===1);
        expect(guest.closeReason).toBe(expectedNameConflict);
        const rejoin=add();await rejoin.auth(relay.guestCode,"guest","Gold");
        await wait(()=>roster(host)?.some((m:any)=>m.id==="guest"&&m.name==="Gold"));
        expect(roster(rejoin)).toEqual(before);
        for(const m of host.messages.filter(m=>m.type==="members"||m.type==="welcome"))
            expect(new Set(m.members.map((x:any)=>x.name)).size).toBe(m.members.length);
    }finally{all.forEach(p=>p.socket.close());relay.close();}
},10000);

test("relay name equality is exact: case and internal whitespace remain meaningful",async()=>{
    const relay=startLanRelay({buildId,listen:"127.0.0.1",port:0});
    const url=`ws://127.0.0.1:${relay.server.port}/lan`,all:ReturnType<typeof peer>[]=[];
    const add=()=>{const p=peer(url);all.push(p);return p;};
    try{
        const host=add();await host.auth(relay.hostCode,"host","Blue Team");
        await wait(()=>host.messages.some(m=>m.type==="welcome"));
        for(const [id,name] of [["case","blue Team"],["space","Blue  Team"]]){
            const g=add();await g.auth(relay.guestCode,id,name);
            await wait(()=>g.messages.some(m=>m.type==="welcome")||g.closed);
            expect(g.closed).toBe(false);
            expect(g.messages[0].members).toContainEqual({id,name});
        }
        // Outer whitespace was already refused by the raw name validator;
        // the real profile input trims first. Do not reinterpret it as a
        // new collision or introduce additional case/space normalization.
        const padded=add();await padded.auth(relay.guestCode,"padded"," Blue Team ");
        await wait(()=>padded.closed);
        expect(padded.closeReason).not.toBe(expectedNameConflict);
        const roster=host.messages.at(-1).members;
        expect(roster.map((r:any)=>r.name)).toEqual(["Blue Team","blue Team","Blue  Team"]);
    }finally{all.forEach(p=>p.socket.close());relay.close();}
},10000);
