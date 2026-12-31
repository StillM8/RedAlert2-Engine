import { KeyCommandType } from './KeyCommandType';
import { TriggerMode, KeyCommand } from './KeyCommand';
export class KeyboardHandler {
    static anyModifierCommands = [KeyCommandType.PlanningMode];
    private keyBinds: any;
    private devMode: boolean;
    private commands: Map<string, any>;
    private isPaused: boolean;
    private heldTypeSelect?: { keyCode: number; command: any };
    constructor(keyBinds: any, devMode: boolean) {
        this.keyBinds = keyBinds;
        this.devMode = devMode;
        this.commands = new Map();
        this.isPaused = false;
    }
    registerCommand(commandType: string, command: any): void {
        if (this.commands.has(commandType))
            throw new Error("Duplicate command " + commandType);
        this.commands.set(commandType, command);
    }
    unregisterCommand(commandType: string): void {
        if (commandType === KeyCommandType.TypeSelect) this.cancelHeldTypeSelect();
        this.commands.delete(commandType);
    }
    executeCommand(commandType: string): void {
        const command = this.commands.get(commandType);
        if (command && !this.isPaused) {
            if (typeof command === "function") {
                command();
            }
            else if (command.triggerMode !== TriggerMode.KeyDownUp) {
                command.execute(command.triggerMode === TriggerMode.KeyUp);
            }
            else {
                if (commandType === KeyCommandType.TypeSelect) this.cancelHeldTypeSelect();
                command.execute(false);
                command.execute(true);
            }
        }
    }
    handleKeyDown(keyEvent: KeyboardEvent): void {
        if (keyEvent.key === "Backspace") {
            keyEvent.preventDefault();
            keyEvent.stopPropagation();
        }
        if (!(keyEvent.repeat ||
            (["F5", "F12"].includes(keyEvent.key) && this.devMode))) {
            let commandType = this.keyBinds.getCommandType(keyEvent);
            if (commandType === undefined) {
                commandType = this.getNoModCmdType(keyEvent.keyCode);
            }
            if (commandType !== undefined) {
                keyEvent.preventDefault();
                keyEvent.stopPropagation();
                const command = this.commands.get(commandType);
                if (command && !this.isPaused) {
                    if (typeof command === "function") {
                        command();
                    }
                    else if (command.triggerMode !== TriggerMode.KeyUp) {
                        if (commandType === KeyCommandType.TypeSelect && command.triggerMode === TriggerMode.KeyDownUp) {
                            if (this.heldTypeSelect?.keyCode === keyEvent.keyCode) return;
                            this.cancelHeldTypeSelect();
                            this.heldTypeSelect = { keyCode: keyEvent.keyCode, command };
                        }
                        command.execute(false);
                    }
                }
            }
        }
    }
    handleKeyUp(keyEvent: KeyboardEvent): void {
        // Release the admitted physical key even if its modifiers or binding changed.
        const held = this.heldTypeSelect;
        if (held?.keyCode === keyEvent.keyCode) {
            this.heldTypeSelect = undefined;
            if (!this.isPaused && this.commands.get(KeyCommandType.TypeSelect) === held.command) {
                held.command.execute(true);
            }
            else held.command.cancel?.();
            return;
        }
        if (keyEvent.key === "Alt") {
            keyEvent.preventDefault();
            keyEvent.stopPropagation();
        }
        else if (!this.isPaused) {
            let commandType = this.keyBinds.getCommandType(keyEvent);
            if (commandType === undefined) {
                commandType = this.getNoModCmdType(keyEvent.keyCode);
            }
            if (commandType !== undefined && commandType !== KeyCommandType.TypeSelect) {
                const command = this.commands.get(commandType);
                if (command &&
                    typeof command !== "function" &&
                    (command.triggerMode === TriggerMode.KeyUp ||
                        command.triggerMode === TriggerMode.KeyDownUp)) {
                    command.execute(true);
                }
            }
        }
    }
    getNoModCmdType(keyCode: number): string | undefined {
        const commandType = this.keyBinds.getCommandType({
            keyCode: keyCode,
            altKey: false,
            ctrlKey: false,
            shiftKey: false,
            metaKey: false,
        });
        if (commandType) {
            const command = this.commands.get(commandType);
            if (command &&
                typeof command !== "function" &&
                KeyboardHandler.anyModifierCommands.includes(commandType)) {
                return commandType;
            }
        }
    }
    cancelHeldTypeSelect(): void {
        const held = this.heldTypeSelect;
        this.heldTypeSelect = undefined;
        held?.command.cancel?.();
    }
    pause(): void {
        this.cancelHeldTypeSelect();
        this.isPaused = true;
    }
    unpause(): void {
        this.isPaused = false;
    }
    dispose(): void {
        this.cancelHeldTypeSelect();
        this.commands.clear();
    }
}
