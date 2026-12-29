import { ActionType } from './ActionType';
import type { OrderActionContext } from './OrderActionContext';
export class ActionFactory {
    private factories: Map<ActionType, any>;
    private orderActionContext?: OrderActionContext;
    constructor() {
        this.factories = new Map();
    }
    setRegisteredOrderActionContext(context: OrderActionContext): void {
        this.orderActionContext = context;
    }
    getRegisteredOrderActionContext(): OrderActionContext | undefined {
        return this.orderActionContext;
    }
    registerFactory(actionType: ActionType, factory: any): void {
        this.factories.set(actionType, factory);
    }
    create(actionType: ActionType): any {
        const factory = this.factories.get(actionType);
        if (!factory) {
            throw new Error(`No factory registered for action type ${actionType}`);
        }
        return factory.create();
    }
}
