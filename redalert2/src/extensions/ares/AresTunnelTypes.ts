interface TunnelIniReader {
    getSection(name:string):{entries:ReadonlyMap<string,unknown>;getString(key:string):string}|undefined;
}

/** A declared Ares tunnel network is not the mobile Tunnel locomotor. */
export interface AresTunnelType {
    readonly name:string;
    readonly passengers:number;
    readonly maxSize:number;
}
export function normalizeAresTunnelName(name:unknown):string {
    const key=String(name??"").trim().toLocaleLowerCase("en-US");
    return key==="none"||key==="<none>"?"":key;
}
export function parseAresTunnelTypes(ini:TunnelIniReader):ReadonlyMap<string,AresTunnelType> {
    const result=new Map<string,AresTunnelType>();
    for(const raw of ini.getSection("TunnelTypes")?.entries.values()??[]){
        const name=normalizeAresTunnelName(Array.isArray(raw)?raw.join(","):raw);
        if(!name||name.includes(",")||result.has(name))continue;
        const section=ini.getSection(name);
        const slots=Number(section?.getString("Passengers")??"");
        const size=Number(section?.getString("MaxSize")??"");
        result.set(name,{name,passengers:Number.isSafeInteger(slots)&&slots>0?slots:0,maxSize:Number.isFinite(size)&&size>0?size:0});
    }
    return result;
}
export function resolveAresTunnelType(rules:any,gameRules:any):AresTunnelType|undefined {
    const name=normalizeAresTunnelName(rules?.aresBuilding?.tunnel);
    if(!name)return undefined;
    // Weapon/turret/capturable entrance combinations are explicitly not supported
    // by the Ares manual. Multifunction factory/garrison/ordinary passenger
    // holds are outside this bounded entrance slice and also fail closed.
    // Do not silently rewrite authored TechnoType behavior.
    if(rules.primary||rules.secondary||rules.weaponCount||rules.turret||rules.capturable||
        rules.factory||rules.canBeOccupied||Number(rules.passengers??0)>0)return undefined;
    return gameRules?.aresTunnelTypes?.get(name);
}
