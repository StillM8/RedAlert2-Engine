import { CompositeDisposable } from '../util/disposable/CompositeDisposable';
import { AppLogger } from '@/util/logger';
import { ActionQueue } from './action/ActionQueue';
import { ActionsApi } from './api/ActionsApi';
import { EventsApi } from './api/EventsApi';
import { GameApi } from './api/GameApi';
import { LoggerApi } from './api/LoggerApi';
import { ProductionApi } from './api/ProductionApi';
import { AiDifficulty } from './gameopts/GameOpts';
import {GameModeType} from "./ini/GameModeType";
import {takeOrdinaryEasyGarrisonEmission,type EasyGarrisonEmission} from "./gameobject/task/OrdinaryEasyGarrisonEmission";
import {ActionType} from "./action/ActionType";
import {OrderType} from "./order/OrderType";

const logger = AppLogger.get('BotManager');

export class BotManager {
    private actionFactory: any;
    private actionQueue: ActionQueue;
    private botFactory: any;
    private botDebugIndex: any;
    private actionLogger: any;
    private bots: Map<any, any>;
    private disposables: CompositeDisposable;
    private gameApi?: GameApi;
    private initializedGame?: object;
    private readonly successfullyInitialized = new WeakMap<object, object>();
    private processingAction?: object;
    private processingPrecedingAction?:object;
    private processingDepth = 0;
    static factory(actionFactory: any, botFactory: any, botDebugIndex: any, actionLogger: any): BotManager {
        return new this(actionFactory, new ActionQueue(), botFactory, botDebugIndex, actionLogger);
    }
    constructor(actionFactory: any, actionQueue: ActionQueue, botFactory: any, botDebugIndex: any, actionLogger: any) {
        this.actionFactory = actionFactory;
        this.actionQueue = actionQueue;
        this.botFactory = botFactory;
        this.botDebugIndex = botDebugIndex;
        this.actionLogger = actionLogger;
        this.bots = new Map();
        this.disposables = new CompositeDisposable();
    }
    init(game: any): void {
        // Missions own their houses through scenario scripts/teams. A prop-only house
        // is a valid opponent there; a skirmish bot would resign and destroy its props.
        // A mission House.IQ is not a lobby difficulty or permission to run a custom bot.
        if (game.campaignMode) return;
        this.gameApi = new GameApi(game, true);
        this.initializedGame = game;
        const eventsApi = new EventsApi(game.events);
        const aiCombatants = game.getCombatants().filter((c: any) => c.isAi);
        logger.info(`[BotManager] Initializing ${aiCombatants.length} AI player(s)`);
        for (const combatant of aiCombatants) {
            try {
                const bot = this.botFactory.create(combatant);
                this.bots.set(combatant, bot);
                logger.info(`[BotManager] Created bot "${bot.name}" (${bot.constructor.name}) for country "${combatant.country?.name ?? '?'}"`);
            } catch (e) {
                logger.error(`[BotManager] Failed to create bot for "${combatant.name}":`, e);
            }
        }
        this.updateDebugBotIndex(this.botDebugIndex.value, game);
        const debugIndexHandler = (index: number) => this.updateDebugBotIndex(index, game);
        this.botDebugIndex.onChange.subscribe(debugIndexHandler);
        this.disposables.add(() => this.botDebugIndex.onChange.unsubscribe(debugIndexHandler));
        eventsApi.subscribe((event: any) => {
            this.bots.forEach(bot => {
                try {
                    bot.onGameEvent(event, this.gameApi);
                } catch (e) {
                    logger.error(`[BotManager] Bot "${bot.name}" onGameEvent error:`, e);
                }
            });
        });
        this.disposables.add(eventsApi);
        for (const bot of this.bots.values()) {
            try {
                const player = game.getPlayerByName(bot.name);
                if (!player) {
                    logger.error(`[BotManager] Player "${bot.name}" not found in game`);
                    continue;
                }
                if (!player.production) {
                    logger.error(`[BotManager] Player "${bot.name}" has no production system`);
                    continue;
                }
                bot.setGameApi(this.gameApi);
                bot.setActionsApi(new ActionsApi(game, this.actionFactory, this.actionQueue, bot));
                bot.setProductionApi(new ProductionApi(player.production));
                bot.setLogger(new LoggerApi(AppLogger.get(bot.name) as any, this.gameApi));
                logger.info(`[BotManager] APIs set for bot "${bot.name}", calling onGameStart...`);
                bot.onGameStart(this.gameApi);
                this.successfullyInitialized.set(player, bot);
                logger.info(`[BotManager] Bot "${bot.name}" onGameStart completed successfully`);
            } catch (e) {
                logger.error(`[BotManager] Bot "${bot.name}" initialization failed:`, e);
            }
        }
        logger.info(`[BotManager] Initialization complete. ${this.bots.size} bot(s) active.`);
    }
    update(gameState: any): void {
        if (gameState.campaignMode) return;
        let precedingSuccessful:object|undefined;
        for (const action of this.actionQueue.dequeueAll()) {
            try {
                const previous = this.processingAction,previousPreceding=this.processingPrecedingAction;
                ++this.processingDepth;
                this.processingAction = action;
                this.processingPrecedingAction=precedingSuccessful;
                try {
                    (action as any).process();
                }
                finally {
                    this.processingAction = previous;
                    this.processingPrecedingAction=previousPreceding;
                    --this.processingDepth;
                }
                const actionLog = (action as any).print();
                if (actionLog) {
                    this.actionLogger?.debug?.(`(${action.player.name})@${gameState.currentTick}: ${actionLog}`);
                }
                precedingSuccessful=action;
            } catch (e) {
                precedingSuccessful=undefined;
                logger.error(`[BotManager] Action process error @tick ${gameState.currentTick}:`, e);
            }
        }
        for (const combatant of gameState.getCombatants().filter((c: any) => c.isAi)) {
            const bot = this.bots.get(combatant);
            if (!bot) {
                continue;
            }
            try {
                bot.onGameTick(this.gameApi);
            } catch (e) {
                if (gameState.currentTick % 150 === 0) {
                    logger.error(`[BotManager] Bot "${bot.name}" onGameTick error @tick ${gameState.currentTick}:`, e);
                }
            }
        }
    }
    /** Exact initial authored single-Easy Battle roster, no custom or
     * hidden controller. Separate from Normal paid-building authority. */
    getOrdinaryEasyNeutralGarrisonController(game:any,owner:any):{bot:any;lobbySlot:number}|undefined{
        if(game!==this.initializedGame||game?.botManager!==this||!this.gameApi||game.campaignMode!==false||
            game.gameModeType!==GameModeType.Battle||game.rules?.multiEngineerPolicy!=="legacy"||
            game.rules?.npatchEdition!=="none"||game.rules?.phobosEdition!=="none")return;
        const players=game.playerList?.getAll?.(),ai=game.gameOpts?.aiPlayers,human=game.gameOpts?.humanPlayers,neutral=game.getCivilianPlayer?.();
        if(!Array.isArray(players)||players.length!==3||!Array.isArray(ai)||ai.length>8||!Array.isArray(human))return;
        const slots=ai.flatMap((info:any,i:number)=>info==null?[]:[{info,i}]),humans=human.filter((h:any)=>h!=null);
        if(slots.length!==1||humans.length!==1||players[1]!==owner||players[2]!==neutral||neutral?.name!=="@@NEUTRAL@@"||
            neutral.playerListIndex!==2||neutral.isNeutral!==true||neutral.isAi!==false||neutral.isObserver)return;
        const h=players[0],{info,i}=slots[0],name=game.getAiPlayerName?.(i),bot=this.bots.get(owner);
        if(typeof humans[0]?.name!=="string"||typeof name!=="string"||h?.name!==humans[0].name||h.playerListIndex!==0||h.isAi!==false||h.isNeutral||h.isObserver||h.defeated!==false||h.resigned||h.dropped||
            info?.difficulty!==AiDifficulty.Easy||info.customBotId!==undefined||owner?.name!==name||owner.playerListIndex!==1||
            owner.isAi!==true||owner.aiDifficulty!==AiDifficulty.Easy||owner.customBotId!==undefined||owner.isNeutral||owner.isObserver||
            owner.defeated!==false||owner.resigned||owner.dropped||this.bots.size!==1||!bot||
            this.botFactory?.isCanonicalEasyBot?.(bot)!==true||this.successfullyInitialized.get(owner)!==bot||
            bot.gameApi!==this.gameApi||!bot.actionsApi||!bot.productionApi||bot.name!==name||bot.country!==owner.country?.name)return;
        return {bot,lobbySlot:i};
    }
    getOrdinaryEasyNeutralGarrisonMission(game:any,actor:any,host:any){
        const source=this.getOrdinaryEasyNeutralGarrisonController(game,actor?.owner);
        if(!source||!host||host.owner!==game.getCivilianPlayer?.())return;
        const mission=source.bot.getOrdinaryEasyNeutralGarrisonMission?.(actor.id,host.id,host.owner.name);
        return mission?{...source,mission}:undefined;
    }
    takeOrdinaryEasyNeutralGarrisonSource(game:any,action:object,actor:any,host:any):
        {pair:EasyGarrisonEmission;bot:object;lobbySlot:number}|undefined{
        if(this.processingDepth!==1||this.processingAction!==action||!this.processingPrecedingAction)return;
        const pair=takeOrdinaryEasyGarrisonEmission(action);
        if(!pair||pair.game!==game||pair.order!==action||pair.select!==this.processingPrecedingAction||
            pair.actor!==actor||pair.host!==host||pair.emittedTick+1!==game.currentTick)return;
        const select=pair.select as any,current=pair.order as any;
        if(select.player!==actor.owner||current.player!==actor.owner||select.actionType!==ActionType.SelectUnits||
            !Array.isArray(select.unitIds)||select.unitIds.length!==1||select.unitIds[0]!==actor.id||
            current.actionType!==ActionType.OrderUnits||current.orderType!==OrderType.Occupy||current.queue!==false||
            current.target?.obj!==host)return;
        const source=this.getOrdinaryEasyNeutralGarrisonMission(game,actor,host);
        if(!source||source.bot.actionsApi!==pair.api||source.mission!==pair.mission||
            source.mission.getOrdinaryGarrisonLastOrderTick()!==pair.emittedTick)return;
        return {pair,bot:source.bot,lobbySlot:source.lobbySlot};
    }
    isOrdinaryEasyNeutralGarrisonQueueEmpty():boolean{return this.actionQueue.isEmpty();}
    /** The proven player-neutral ordinary slice has no autonomous controller.
     * This is only read-only admission evidence, not a change to bot setup. */
    isPlayerNeutralGarrisonHumanOnly(game:any):boolean{
        return game===this.initializedGame&&game?.botManager===this&&!!this.gameApi&&this.bots.size===0;
    }
    /** The first-load ordinary paid gather proof has no autonomous state. */
    isOrdinaryPaidGatherHumanOnly(game:any):boolean{
        return game===this.initializedGame&&game?.botManager===this&&!!this.gameApi&&this.bots.size===0&&this.actionQueue.isEmpty();
    }
    /** Narrow authority for the ordinary paid BuildUp codec, not a general
     * bot-state serialization API. Validate every occupied lobby AI slot and
     * actual controller, including defeated houses omitted by getCombatants.
     * The genuine lobby has at most eight AI slots (holes are legal). */
    getOrdinaryNormalAiController(game: any, owner: any): {bot: object; lobbySlot: number} | undefined {
        if (game !== this.initializedGame || game?.botManager !== this || game.campaignMode !== false || !this.gameApi ||
            game.rules?.multiEngineerPolicy !== "legacy" || game.rules?.npatchEdition !== "none" ||
            game.rules?.phobosEdition !== "none" || owner?.isAi !== true) return;
        const slots = game.gameOpts?.aiPlayers, players = game.playerList?.getAll?.();
        if (!Array.isArray(slots) || slots.length > 8 || !Array.isArray(players)) return;
        const expected = new Set<object>();
        const controllers = new Set<object>();
        let selected: {bot: object; lobbySlot: number} | undefined;
        for (let i = 0; i < slots.length; i++) {
            const info = slots[i];
            if (info === null || info === undefined) continue;
            if (typeof info !== "object" || info.difficulty !== AiDifficulty.Normal ||
                info.customBotId !== undefined) return;
            const name = game.getAiPlayerName?.(i);
            if (typeof name !== "string") return;
            const matches = players.filter(player => player?.name === name);
            if (matches.length !== 1) return;
            const player = matches[0];
            const bot = this.bots.get(player);
            if (expected.has(player) || !Number.isSafeInteger(player.playerListIndex) ||
                players[player.playerListIndex] !== player || player.isAi !== true ||
                player.aiDifficulty !== AiDifficulty.Normal || player.customBotId !== undefined ||
                player.isNeutral || player.isObserver ||
                !bot || controllers.has(bot) ||
                this.botFactory?.isCanonicalNormalBot?.(bot) !== true ||
                this.successfullyInitialized.get(player) !== bot || bot.gameApi !== this.gameApi ||
                !bot.actionsApi || !bot.productionApi || bot.name !== name ||
                bot.country !== player.country?.name) return;
            expected.add(player);
            controllers.add(bot);
            if (player === owner) selected = {bot, lobbySlot: i};
        }
        // No hidden, unmatched, failed-init or non-Normal AI owner/controller.
        if (!selected || this.bots.size !== expected.size ||
            players.some(player => player?.isAi === true && !expected.has(player))) return;
        return selected;
    }

    /** A human-turn/replay-injected Action assigned an AI owner is not a
     * real autonomous dequeued action. Authority lasts only during the exact
     * synchronous original process call, and never during a nested call. */
    isProcessingOrdinaryNormalAiAction(action: object | undefined, owner: any): boolean {
        return !!action && this.processingDepth === 1 && this.processingAction === action &&
            (action as any).player === owner;
    }
    /** Pending autonomous actions are not stored in the checkpoint. This
     * narrow qualified slice only admits an empty actual pending queue. */
    isOrdinaryNormalAiCheckpointQueueEmpty(): boolean {
        return this.actionQueue.isEmpty();
    }

    private updateDebugBotIndex(index: number, game: any): void {
        const debugBotName = index > 0 ? game.getAiPlayerName(index) : undefined;
        for (const bot of this.bots.values()) {
            bot.setDebugMode(bot.name === debugBotName);
        }
    }
    dispose(): void {
        this.gameApi = undefined;
        this.initializedGame = undefined;
        this.bots.clear();
        this.disposables.dispose();
    }
}
