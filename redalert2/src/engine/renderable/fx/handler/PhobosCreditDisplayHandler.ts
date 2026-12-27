import {allowsCreditViewer} from "@/extensions/phobos/ImpactCreditDisplay";
import {EventType} from "@/game/event/EventType";
import type {PhobosImpactCreditDisplayEvent} from "@/game/event/PhobosImpactCreditDisplayEvent";
import {PhobosCreditTextFx} from "../PhobosCreditTextFx";
import type {WorldScene} from "@/engine/renderable/WorldScene";

interface CreditGame {
    currentTick:number;
    events:{subscribe(type:EventType,callback:(e:PhobosImpactCreditDisplayEvent)=>void):()=>void};
    alliances:{areAllied(first:any,second:any):boolean};
    map:{tiles:{getByMapCoords(rx:number,ry:number):any}};
    mapShroudTrait:{getPlayerShroud(viewer:object):{isShrouded(tile:any,elevation:number):boolean}|undefined};
}
/** Filter on the visual client only: the transaction must not depend on who can see it. */
export class PhobosCreditDisplayHandler {
    private readonly running=new Set<PhobosCreditTextFx>();
    private unsubscribe?:()=>void;
    constructor(private readonly game:CreditGame,private readonly viewer:object|undefined,
        private readonly manager:{addEffect(fx:PhobosCreditTextFx):void},
        private readonly scene:Pick<WorldScene,"camera"|"viewport">,private readonly currency:string){}
    private receive=(e:PhobosImpactCreditDisplayEvent):void=>{
        const v=this.viewer;
        if(!v || !allowsCreditViewer(e.display.houses,e.house,v,(a,b)=>this.game.alliances.areAllied(a,b))) return;
        const tile=this.game.map.tiles.getByMapCoords(e.cellX,e.cellY);
        const shroud=this.game.mapShroudTrait.getPlayerShroud(v);
        if(!tile || !shroud || shroud.isShrouded(tile,e.elevation))return;
        // Game.update increments currentTick after dispatching events. The
        // completed frame displayed by the map is one less than the next tick.
        const fx=new PhobosCreditTextFx(e,this.currency,this.scene,()=>this.game.currentTick-1,()=>this.running.delete(fx));
        this.running.add(fx);this.manager.addEffect(fx);
    };
    init():void{this.unsubscribe??=this.game.events.subscribe(EventType.PhobosImpactCreditDisplay,this.receive);}
    dispose():void{this.unsubscribe?.();this.unsubscribe=undefined;for(const fx of this.running)fx.dispose();}
}
