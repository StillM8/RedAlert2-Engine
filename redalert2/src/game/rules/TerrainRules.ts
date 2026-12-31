import { ObjectRules } from './ObjectRules';
import { TheaterType } from '@/engine/TheaterType';
import { ObjectType } from '@/engine/type/ObjectType';
export enum OccupationBits {
    All = 7,
    Right = 1,
    Left = 2,
    Bottom = 4
}
function testOccupationBit(subCell: number, bits: number): boolean {
    switch (subCell) {
        case 0:
        case 1:
            return true;
        case 2:
            return (bits & OccupationBits.Right) !== 0;
        case 3:
            return (bits & OccupationBits.Left) !== 0;
        case 4:
            return (bits & OccupationBits.Bottom) !== 0;
        default:
            throw new Error(`Invalid subCell "${subCell}"`);
    }
}
export class TerrainRules extends ObjectRules {
    public animationRate!: number;
    public animationProbability!: number;
    public gate!: boolean;
    public immune!: boolean;
    public isAnimated!: boolean;
    public snowOccupationBits!: number;
    public spawnsTiberium!: boolean;
    public strength!: number;
    public radarInvisible!: boolean;
    public temperateOccupationBits!: number;
    /** Selected 0.4.0.2 TerrainType options; neither changes the base terrain image. */
    public readonly phobosIsPassable: boolean;
    public readonly phobosCanBeBuiltOn: boolean;
    /** Packed sRGB terrain minimap override; undefined preserves the ordinary color. */
    public readonly phobosMinimapColor?: number;
    constructor(type: ObjectType, ini: any, index: number = -1, generalRules?: any, phobosEdition: string = "none") {
        super(type, ini, index, generalRules);
        this.parse();
        // Pinned Phobos boolean parser accepts Y/T/1 prefixes. Both
        // Valueable<bool> defaults are false (not later global fallbacks).
        const enabled = (key: string) => /^[YT1]/i.test(ini.getString(key).trim());
        this.phobosIsPassable = phobosEdition === "0.4.0.2" && enabled("IsPassable");
        this.phobosCanBeBuiltOn = phobosEdition === "0.4.0.2" && enabled("CanBeBuiltOn");
        if (phobosEdition === "0.4.0.2") {
            const parts = ini.getString("MinimapColor").split(",").map((s: string) => s.trim());
            if (parts.length === 3 && parts.every((s: string) => /^\d{1,3}$/.test(s) && Number(s) <= 255)) {
                const [r, g, b] = parts.map(Number);
                this.phobosMinimapColor = (r << 16) | (g << 8) | b;
            }
        }
    }
    protected parse(): void {
        super.parse();
        this.animationRate = this.ini.getNumber("AnimationRate");
        this.animationProbability = this.ini.getNumber("AnimationProbability");
        this.gate = this.ini.getBool("Gate");
        this.immune = this.ini.getBool("Immune");
        this.isAnimated = this.ini.getBool("IsAnimated");
        this.snowOccupationBits = this.normalizeOccupationBits(this.ini.getNumber("SnowOccupationBits", OccupationBits.All));
        this.spawnsTiberium = this.ini.getBool("SpawnsTiberium");
        this.strength = this.ini.getNumber("Strength");
        this.radarInvisible = this.ini.getBool("RadarInvisible");
        this.temperateOccupationBits = this.normalizeOccupationBits(this.ini.getNumber("TemperateOccupationBits", OccupationBits.All));
    }
    private normalizeOccupationBits(bits: number): number {
        return (bits + 8 * Math.abs(Math.floor(bits / 8))) % 8;
    }
    public getOccupationBits(theaterType: TheaterType): number {
        return theaterType !== TheaterType.Snow
            ? this.temperateOccupationBits
            : this.snowOccupationBits;
    }
    public getOccupiedSubCells(theaterType: TheaterType): number[] {
        if (this.phobosIsPassable) return [];
        const bits = this.getOccupationBits(theaterType);
        const allSubCells = [0, 1, 2, 3, 4];
        if (bits === OccupationBits.All) {
            return allSubCells;
        }
        const occupiedSubCells: number[] = [];
        for (const subCell of allSubCells) {
            if (testOccupationBit(subCell, bits)) {
                occupiedSubCells.push(subCell);
            }
        }
        return occupiedSubCells;
    }
}
