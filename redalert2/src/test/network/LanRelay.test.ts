import { expect, test } from "bun:test";
import { parseLanRelayCode, formatLanRelayCode, LAN_RELAY_MAX_FRAME } from "../../../scripts/lan-relay-protocol";
import { startLanRelay } from "../../../scripts/lan-relay";

const wait=async (fn:()=>boolean) => {
    const until=Date.now()+2500;
    while(!fn()&&Date.now()<until)await new Promise(r=>setTimeout(r,5));
    if(!fn())throw Error("Timed out waiting for relay event");
};
function peer(url:string,origin="http://127.0.0.1:4000") {
    const socket=new WebSocket(url,{headers:{Origin:origin}} as any),messages:any[]=[];
    let open=false,closed=false,failed=false,closeCode=0;
    socket.onopen=()=>open=true; socket.onerror=()=>failed=true;
    socket.onclose=e=>{closed=true;closeCode=e.code;};
    socket.onmessage=e=>messages.push(JSON.parse(String(e.data)));
    return {socket,messages,get open(){return open;},get closed(){return closed;},get failed(){return failed;},get closeCode(){return closeCode;},
        async auth(code:string,id:string,name=id){await wait(()=>open);const c=parseLanRelayCode(code);socket.send(JSON.stringify({type:"auth",version:1,role:c.role,token:c.token,self:{id,name}}));},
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
    expect(()=>startLanRelay({listen:"0.0.0.0",port:0})).toThrow();
    expect(()=>startLanRelay({listen:"127.0.0.1",port:0,origins:["https://example.com"]})).toThrow();
});
test("real relay denies foreign Origin, guest before host, invalid/duplicate tokens, host spoof and late join; authenticates and routes messages",async()=>{
    const relay=startLanRelay({listen:"127.0.0.1",port:0});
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
    const relay=startLanRelay({listen:"127.0.0.1",port:0}),url=`ws://127.0.0.1:${relay.server.port}/lan`;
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
    const relay=startLanRelay({listen:"127.0.0.1",port:0}),url=`ws://127.0.0.1:${relay.server.port}/lan`;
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
