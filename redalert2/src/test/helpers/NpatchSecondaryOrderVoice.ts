import { IniFile } from "@/data/IniFile";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { CombatantUi } from "@/gui/screen/game/CombatantUi";
import { ActionFilter, DefaultActionHandler } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { startBranchingCampaign } from "./BranchingCampaign";

export interface VoiceCase {
    stock?: boolean; rank?: 0|1|2; explicit?: boolean; noSecondaryVoice?: boolean; primary?: boolean; move?: boolean; group?: boolean; force?: boolean;
}
export function exerciseOrderVoice(cfg:VoiceCase = {}) {
    const guns=["First","Second","FirstE","SecondE"].map((name,i)=>
        `[${name}]\nDamage=50\nRange=10\nROF=8\nSpeed=100\nFireOnce=yes\nProjectile=Spark\nWarhead=${i%2?"DAMAGE":"FirstWH"}`).join("\n");
    const overlay=new IniFile(`[General]
VeteranRatio=1
VeteranCap=2
[VAN]
Cost=99
Trainable=yes
LeadershipRating=9
ROT=20
Sight=12
CanPassiveAquire=no
Primary=First
Secondary=Second
ElitePrimary=FirstE
EliteSecondary=SecondE
VoiceAttack=OrderGeneric
VoiceMove=OrderMove
${cfg.noSecondaryVoice?"":"VoiceSecondaryWeaponAttack=OrderAlternate"}
${cfg.explicit?"VoiceSecondaryEliteWeaponAttack=OrderElite":""}
[VehicleTypes]
1=TOKEN
2=SOFT
3=JUNIOR
[JUNIOR]
Primary=Second
Strength=200
Speed=5
ROT=20
Owner=Indigo,Ochre
LeadershipRating=1
VoiceAttack=OrderJunior
CanPassiveAquire=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[TOKEN]
Strength=1
Cost=100
Armor=light
Owner=Indigo,Ochre
CanPassiveAquire=no
[SOFT]
Strength=500
Armor=light
Owner=Indigo,Ochre
CanPassiveAquire=no
[Warheads]
1=FirstWH
[FirstWH]
Verses=100%,100%,100%,100%,100%,100%,100%,0%,100%,100%,100%
[Spark]
Inviso=yes
AG=yes
${guns}`);
    const units=["Lead,VAN,19,20","Guard,TOKEN,21,20","Guard,TOKEN,22,20","Guard,SOFT,21,21",...(cfg.group?["Lead,JUNIOR,20,20"]:[])].map((s,i)=>{
        const [house,type,x,y]=s.split(","); return i+"="+[house,type,256,x,y,64,"Guard","None",0,-1,0,0,0,-1,"None","None","None",0].join(",");
    }).join("\n");
    const b=startBranchingCampaign(undefined,undefined,1,s=>s+"\n[Units]\n"+units,
        {edition:"none",npatchEdition:cfg.stock?"none":"extended-169",rulesOverlay:overlay,
            artOverlay:new IniFile("[TOKEN]\nVoxel=yes\n[SOFT]\nVoxel=yes\n[JUNIOR]\nVoxel=yes")});
    try {
        const {game,local}=b,objects=game.world.getAllObjects() as any[];
        const actor=objects.find(o=>o.name==="VAN"),tokens=objects.filter(o=>o.name==="TOKEN");
        const target=objects.find(o=>o.name===(cfg.primary?"SOFT":"DEPOT"));
        const shots:string[]=[], ranks:number[]=[],sounds:string[]=[],orders:number[]=[];
        game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===actor)shots.push(e.weapon.rules.name);});
        game.events.subscribe(EventType.UnitPromote,e=>{if(e.target===actor)ranks.push(e.level);});
        for(const token of tokens.slice(0,cfg.rank??2)) {
            b.actions.orderUnits([actor.id],OrderType.Attack,token.id);
            for(let n=0;n<100&&!token.isDestroyed;n++)b.step();
            if(!token.isDestroyed)throw Error("No training kill: "+JSON.stringify(shots));
        }
        const warmup=shots.splice(0),rank=actor.veteranLevel,selection=game.getUnitSelection();
        if(cfg.group)selection.addToSelection(objects.find(o=>o.name==="JUNIOR"));
        selection.addToSelection(actor);
        const handler=DefaultActionHandler.factory({createTransientAnim(){}},selection,
            {getSelectedUnits:()=>selection.getSelectedUnits()},local,game.map,game,{});
        const winners:number[]=[];
        const feedback=new SoundHandler(game,{}, {},{play:(id:string)=>sounds.push(id)},{},{},{},local);
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,game,local.name);
        const ui=new CombatantUi(game,local,true,b.queue,factory,{},{},{},feedback,{},{},{},{},{},{},{},{},{},{},{},{},{},{});
        handler.onOrder.subscribe(({orderType,target,feedbackType,feedbackUnit})=>{
            winners.push(feedbackUnit?.id);orders.push(orderType);(ui as any).pushOrder(orderType,target,feedbackType,feedbackUnit);
        });
        const tile=cfg.move?game.map.tiles.getByMapCoords(19,22):target.tile;
        const accepted=handler.execute({tile,gameObject:cfg.move?undefined:target},selection.getSelectedUnits(),ActionFilter.NoSelect,false,false,cfg.force?{ctrlKey:true}:undefined);
        const before=target.healthTrait.getHitPoints(), hashes:number[]=[];
        for(let i=0;i<36;i++){b.step();hashes.push(game.getHash());}
        return {warmup,rank,ranks,sounds,orders,winningActor:winners.length===1 && winners[0]===actor.id,accepted,shots,before,after:target.healthTrait.getHitPoints(),hashes};
    } finally { b.dispose(); }
}
