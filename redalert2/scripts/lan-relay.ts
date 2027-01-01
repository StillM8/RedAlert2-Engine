// Explicit, single-room, trusted-LAN relay. No web assets, persistence,
// discovery, public signaling, authentication callbacks, or external traffic.
import {randomBytes, timingSafeEqual} from "node:crypto";
import {existsSync, readFileSync} from "node:fs";
import {
    formatLanRelayCode, isPrivateLanAddress, isLocalRelayBrowserOrigin, isLanRelayBuildId, LAN_RELAY_AUTH_VERSION,
    LAN_RELAY_BUILD_MISMATCH, LAN_RELAY_NAME_CONFLICT, LAN_RELAY_MAX_BUFFER, LAN_RELAY_MAX_FRAME,
    LAN_RELAY_MAX_MEMBERS, type RelayIdentity, type RelayServerMessage,
} from "./lan-relay-protocol";

const DEFAULT_ORIGINS = ["http://127.0.0.1:4000","http://localhost:4000"];
const MAX_SOCKETS = 16, HANDSHAKE_TIMEOUT = 5000;
const WINDOW_MS = 10_000, MAX_WINDOW_BYTES = 64 * 1024 * 1024, MAX_WINDOW_FRAMES = 20_000;
const HOST_MESSAGES = new Set(["state-sync","map-offer","map-chunk","start-game","host-handover"]);
type SocketData = {self?: RelayIdentity; host?: boolean; timer?: ReturnType<typeof setTimeout>;
    windowAt: number; bytes: number; frames: number};
export interface LanRelayOptions {listen: string; port: number; buildId: string; origins?: string[];}

function validName(v: unknown): v is string {
    return typeof v === "string" && v.length > 0 && v.length <= 24 && v.trim() === v && !/[\u0000-\u001f\u007f]/.test(v);
}
function validId(v: unknown): v is string {
    return typeof v === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(v);
}
function matchesToken(value: unknown, expected: string): boolean {
    return typeof value === "string" && /^[0-9a-f]{32}$/.test(value) &&
        timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}
function parseRecord(value: unknown): Record<string, any> | undefined {
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : undefined;
}

export function startLanRelay({listen,port,buildId,origins=[]}: LanRelayOptions) {
    if (!isLanRelayBuildId(buildId)) throw new Error("An explicit valid local relay build identity is required.");
    if (!isPrivateLanAddress(listen)) throw new Error("Choose an explicit private LAN IPv4 address or 127.0.0.1 (not 0.0.0.0).");
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid relay port.");
    if (origins.some(o => !isLocalRelayBrowserOrigin(o))) throw new Error("Additional Origins must be exact http://localhost or http://127.0.0.1 origins.");
    const allowedOrigins = new Set([...DEFAULT_ORIGINS,...origins]);
    const hostToken=randomBytes(16).toString("hex"), guestToken=randomBytes(16).toString("hex"), roomId=randomBytes(6).toString("hex");
    const sockets = new Set<any>(), members = new Map<string,any>();
    let hostSocket: any, permanentlyClosed=false, locked=false;
    function send(ws:any, msg: RelayServerMessage) {
        // Bun closes a socket at its configured backpressure limit; never
        // silently drop decisive lockstep/map messages on a congested peer.
        const result=ws.send(JSON.stringify(msg));
        if (result === 0) ws.close(1013,"Connection congested");
    }
    function roster() {
        const list=Array.from(members.values()).map(s=>s.data.self as RelayIdentity);
        for (const ws of members.values()) send(ws,{type:"members",members:list});
    }
    // New LAN command contexts address exact player names, independently
    // of transport IDs. Never allow a roster which the engine cannot launch.
    function nameConflict(name: string, exceptId?: string): boolean {
        for (const [id, ws] of members)
            if (id !== exceptId && ws.data.self.name === name) return true;
        return false;
    }
    function closeRoom() {
        permanentlyClosed=true;
        for(const ws of sockets) ws.close(1000,"Host left; restart relay for a new room");
    }
    const server=Bun.serve<SocketData>({
        hostname:listen,port,
        fetch(req, srv) {
            const url=new URL(req.url);
            if(url.pathname!=="/lan" || url.search || req.headers.get("upgrade")?.toLowerCase()!=="websocket") return new Response("Not found",{status:404});
            if(!allowedOrigins.has(req.headers.get("origin") ?? "") || permanentlyClosed) return new Response("Forbidden",{status:403});
            if(sockets.size>=MAX_SOCKETS) return new Response("Relay full",{status:503});
            if(srv.upgrade(req,{data:{windowAt:Date.now(),bytes:0,frames:0}})) return;
            return new Response("WebSocket required",{status:400});
        },
        websocket:{
            maxPayloadLength:LAN_RELAY_MAX_FRAME,
            backpressureLimit:LAN_RELAY_MAX_BUFFER,
            closeOnBackpressureLimit:true,
            idleTimeout:60,
            sendPings:true,
            open(ws) {
                sockets.add(ws);
                ws.data.timer=setTimeout(()=>ws.close(1008,"Authentication timed out"),HANDSHAKE_TIMEOUT);
            },
            message(ws, incoming) {
                const d=ws.data;
                if(typeof incoming!=="string") {ws.close(1003,"Text frames only");return;}
                const size=Buffer.byteLength(incoming);
                if(size>LAN_RELAY_MAX_FRAME) {ws.close(1009,"Frame too large");return;}
                const now=Date.now();
                if(now-d.windowAt>=WINDOW_MS){d.windowAt=now;d.bytes=0;d.frames=0;}
                d.bytes+=size; d.frames++;
                if(d.bytes>MAX_WINDOW_BYTES||d.frames>MAX_WINDOW_FRAMES){ws.close(1008,"Relay traffic limit exceeded");return;}
                let m:Record<string,any>|undefined;
                try {m=parseRecord(JSON.parse(incoming));} catch {}
                if(!m){ws.close(1008,"Invalid message");return;}
                if(!d.self){
                    const identity=parseRecord(m.self);
                    const asHost=m.role==="host";
                    if(m.type==="auth" && (m.version!==LAN_RELAY_AUTH_VERSION || m.buildId!==buildId)) {
                        ws.close(1008,LAN_RELAY_BUILD_MISMATCH);return;
                    }
                    const authenticated=m.type==="auth" && !!identity &&
                        validId(identity.id) && validName(identity.name) &&
                        ((asHost&&!hostSocket&&matchesToken(m.token,hostToken)) ||
                            (m.role==="guest"&&!!hostSocket&&!locked&&matchesToken(m.token,guestToken)));
                    if(!authenticated||permanentlyClosed||members.has(identity?.id)||members.size>=LAN_RELAY_MAX_MEMBERS){
                        ws.close(1008,"Invalid code, host not ready, or room unavailable");return;
                    }
                    // Only an otherwise authenticated client receives this
                    // reason; invalid tokens still have the generic refusal.
                    if(nameConflict(identity!.name)){
                        ws.close(1008,LAN_RELAY_NAME_CONFLICT);return;
                    }
                    clearTimeout(d.timer);
                    d.host=asHost; d.self={id:identity!.id,name:identity!.name};
                    if(asHost)hostSocket=ws;
                    members.set(d.self.id,ws);
                    // Every recipient learns the authentic roster before it
                    // receives application envelopes from the joining peer.
                    send(ws,{type:"welcome",version:LAN_RELAY_AUTH_VERSION,buildId,roomId,hostId:hostSocket.data.self.id,
                        members:Array.from(members.values()).map(s=>s.data.self)});
                    for(const other of members.values())if(other!==ws)send(other,{type:"members",members:Array.from(members.values()).map(s=>s.data.self)});
                    return;
                }
                if(m.type==="name"&&validName(m.name)){
                    // Keep the invariant after admission as well. A client
                    // changes its local identity optimistically, so closing
                    // is safer than leaving its identity inconsistent with
                    // the authenticated roster.
                    if(nameConflict(m.name,d.self.id)){
                        ws.close(1008,LAN_RELAY_NAME_CONFLICT);return;
                    }
                    d.self={id:d.self.id,name:m.name};roster();return;
                }
                if(m.type==="chat"&&typeof m.text==="string"&&m.text.length<=512&&m.text.trim()){
                    for(const recipient of members.values())send(recipient,{type:"chat",from:d.self,text:m.text,timestamp:now});
                    return;
                }
                if(m.type==="app" && "payload" in m && (m.to===undefined||validId(m.to)) && (m.except===undefined||validId(m.except))){
                    const payload=parseRecord(m.payload);
                    // Role and sender are server-owned, not accepted from the
                    // client-supplied envelope; no guest can claim host state.
                    if(payload && HOST_MESSAGES.has(payload.type) && !d.host){ws.close(1008,"Host-only message");return;}
                    if(payload?.type==="host-handover")return; // Relay lives on the original host.
                    if(payload?.type==="start-game")locked=true; // no late players in an active match
                    for(const [id,recipient] of members){
                        if(recipient!==ws && (!m.to||m.to===id) && id!==m.except)send(recipient,{type:"app",from:d.self,payload:m.payload});
                    }
                    return;
                }
                ws.close(1008,"Invalid relay message");
            },
            close(ws) {
                clearTimeout(ws.data.timer);sockets.delete(ws);
                const self=ws.data.self;
                if(!self||members.get(self.id)!==ws)return;
                members.delete(self.id);
                if(ws===hostSocket) closeRoom();
                else if(!permanentlyClosed)roster();
            },
        }
    });
    const code=(role:"host"|"guest",token:string)=>formatLanRelayCode({role,address:listen,port:server.port!,token});
    return {server,hostCode:code("host",hostToken),guestCode:code("guest",guestToken),
        close(){closeRoom();server.stop(true);}};
}

/** The normal CLI must run beside the package manifest, never infer an
 * identity from the current working directory or silently accept an unpinned
 * source build. Source QA uses an explicit separate development label. */
export function resolveRelayBuildId(manifestPath: URL, developmentSha?: string): string {
    if(existsSync(manifestPath)) {
        if(developmentSha!==undefined) throw Error("A packaged relay cannot run in development mode.");
        let manifest:any;
        try {manifest=JSON.parse(readFileSync(manifestPath,"utf8"));} catch {throw Error("Invalid PROTOTYPE.json. Re-extract the complete prototype ZIP.");}
        const buildId=`portable:${manifest?.source_sha}`;
        if(manifest?.schema!==1 || manifest?.engine_only!==true || manifest?.lan_relay_included!==true ||
            typeof manifest?.source_sha!=="string" || !isLanRelayBuildId(buildId)) {
            throw Error("Invalid LAN prototype manifest. Re-extract the complete prototype ZIP.");
        }
        return buildId;
    }
    if(developmentSha!==undefined && isLanRelayBuildId(`development:${developmentSha}`)) return `development:${developmentSha}`;
    throw Error("Missing PROTOTYPE.json. Extract the complete LAN prototype ZIP (source QA needs explicit --development <40-hex-id>).");
}
function readArgs(args:string[]):LanRelayOptions {
    let listen="",port=4001,developmentSha:string|undefined; const origins:string[]=[];
    for(let i=0;i<args.length;i+=2){
        const key=args[i],value=args[i+1];
        if(!value)throw Error("Missing value for "+key);
        if(key==="--listen")listen=value;
        else if(key==="--port"&&/^[1-9]\d{0,4}$/.test(value))port=Number(value);
        else if(key==="--origin")origins.push(value);
        else if(key==="--development" && developmentSha===undefined)developmentSha=value;
        else throw Error("Unsupported argument "+key);
    }
    return {listen,port,buildId:resolveRelayBuildId(new URL("./PROTOTYPE.json",import.meta.url),developmentSha),origins};
}
if(import.meta.main){
    try{
        const options=readArgs(Bun.argv.slice(2)),relay=startLanRelay(options);
        console.log("Trusted LAN only. Do not port-forward or use public/untrusted networks.");
        console.log("Required build identity: "+options.buildId);
        if(options.buildId.startsWith("development:"))console.log("Development testing only; this identity is not an exact package proof.");
        console.log("Host: create a LAN room/map, then choose Local Relay and enter this private code:\n"+relay.hostCode);
        console.log("Guests: choose Local Relay in LAN entry and enter this separate code:\n"+relay.guestCode);
        console.log("Closing this terminal stops the transient room.");
        // Bounded token-free handshake for the optional portable launcher.
        // The bind and exact packaged/development identity already succeeded.
        console.log("LAN_RELAY_READY="+JSON.stringify({buildId:options.buildId,listen:options.listen,port:relay.server.port}));
        process.on("SIGINT",()=>{relay.close();process.exit(0);});
        process.on("SIGTERM",()=>{relay.close();process.exit(0);});
    } catch(error){
        console.error((error as Error).message);
        console.error("Usage: bun lan-relay.ts --listen <private IPv4> [--port 4001] [--origin http://127.0.0.1:4000] [--development <40-hex-id>]");
        process.exit(1);
    }
}
