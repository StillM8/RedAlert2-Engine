export interface PlayerData {
    name: string;
    country: any;
    startLocation: any;
    isObserver: boolean;
    isAi: boolean;
    isCombatant: boolean;
    credits: number;
    aiTriggersEnabled?: boolean;
    power: {
        total: number;
        drain: number;
        isLowPower: boolean;
    };
    radarDisabled: boolean;
    /**
     * Ares Firestorm handler state. Absent/false when the content authors no
     * Firestorm, so vanilla rulesets never see it.
     */
    aresFirestormActive?: boolean;
}
