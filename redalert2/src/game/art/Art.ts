import { ObjectArt } from './ObjectArt';
import { ObjectType } from '@/engine/type/ObjectType';
import { ObjectRules } from '@/game/rules/ObjectRules';
import { IniSection } from '@/data/IniSection';
export type ArtResourceExists = (filename: string) => boolean;
export class Art {
    private rules: any;
    private artIni: any;
    private mapFile: any;
    private logger: any;
    private objectArt: Map<any, Map<string, ObjectArt>>;
    constructor(rules: any, artIni: any, mapFile: any, logger: any, private readonly resourceExists?: ArtResourceExists) {
        this.rules = rules;
        this.artIni = artIni;
        this.mapFile = mapFile;
        this.logger = logger;
        this.objectArt = new Map();
        this.parse();
    }
    hasObject(name: string, type: ObjectType): boolean {
        return this.objectArt.get(type)?.has(name) ?? false;
    }
    getObject(name: string, type: ObjectType): ObjectArt {
        if (!name) {
            throw new Error(`Must specify an art name for type "${ObjectType[type]}"`);
        }
        const art = this.objectArt.get(type)?.get(name);
        if (art) {
            return art;
        }
        this.logger?.debug(`Missing art for object "${name}"`);
        return new ObjectArt(type, this.rules.hasObject(name, type)
            ? this.rules.getObject(name, type)
            : new ObjectRules(type, new IniSection(name)), new IniSection(name));
    }
    // Companion to Rules.ensureMapObjectDefaults: register defaulted art for a
    // declared-but-sectionless type so it renders. Civilian buildings ship
    // theater-suffixed SHPs (cala02.tem/.urb), so buildings default Theater=yes.
    registerDefaultedArt(name: string, type: ObjectType): void {
        let artMap = this.objectArt.get(type);
        if (!artMap) {
            artMap = new Map();
            this.objectArt.set(type, artMap);
        }
        if (artMap.has(name)) {
            return;
        }
        const section = new IniSection(name);
        if (type === ObjectType.Building) {
            section.set("Theater", "yes");
        }
        const rules = this.rules.hasObject(name, type)
            ? this.rules.getObject(name, type)
            : new ObjectRules(type, new IniSection(name));
        artMap.set(name, ObjectArt.factory(type, rules, this.artIni, section));
    }
    /** Ordinary native InfantryType reads Crawls from its actual Graphic_Name
     * art section, not a map image override, fallback, inheritance or alternate. */
    isExplicitOrdinaryNonCrawlingInfantry(name: string, objectArt: ObjectArt): boolean {
        const rule=this.rules.hasObject(name,ObjectType.Infantry)&&this.rules.getObject(name,ObjectType.Infantry);
        const section=this.artIni.getSection(name);
        return !!rule && rule.imageName===name && !rule.alternateTheaterArt && !rule.alternateArcticArt &&
            !this.mapFile?.artOverrides && !this.mapFile?.getSection(name)?.has("Image") &&
            !!section && section.name===name && section instanceof IniSection &&
            section.sourceSectionFor("Crawls")===section && section.getString("Crawls")==="no" &&
            this.objectArt.get(ObjectType.Infantry)?.get(name)===objectArt && objectArt.rules===rule &&
            objectArt.art===section && !objectArt.alternateTheaterImageName && objectArt.crawls===false;
    }
    isCanonicalOrdinaryCrawlingInfantry(name: string, objectArt: ObjectArt): boolean {
        const rule=this.rules.hasObject(name,ObjectType.Infantry)&&this.rules.getObject(name,ObjectType.Infantry);
        const section=this.artIni.getSection(name);
        return !!rule && rule.imageName===name && !rule.alternateTheaterArt && !rule.alternateArcticArt &&
            !this.mapFile?.artOverrides && !this.mapFile?.getSection(name)?.has("Image") &&
            !!section && section.name===name && section instanceof IniSection &&
            (!section.has("Crawls") || (section.sourceSectionFor("Crawls")===section && section.getString("Crawls")==="yes")) &&
            this.objectArt.get(ObjectType.Infantry)?.get(name)===objectArt && objectArt.rules===rule &&
            objectArt.art===section && !objectArt.alternateTheaterImageName && objectArt.crawls===true;
    }
    getAnimation(name: string): ObjectArt {
        return this.getObject(name, ObjectType.Animation);
    }
    getProjectile(name: string): ObjectArt {
        const projectile = this.rules.getProjectile(name);
        const imageName = projectile.imageName;
        let section = this.artIni.getSection(imageName);
        if (!section) {
            this.logger?.debug(`Image ${imageName} (Projectile: ${name}) has no section in art.ini`);
            section = new IniSection(imageName);
        }
        return ObjectArt.factory(projectile.type, projectile, this.artIni, section);
    }
    getIni(): any {
        return this.artIni;
    }
    private parse(): void {
        this.rules.allObjectRules.forEach((rules: any[], type: ObjectType) => {
            const artMap = new Map<string, ObjectArt>();
            this.objectArt.set(type, artMap);
            rules.forEach((rule) => {
                const imageSection = this.artIni.getSection(rule.imageName);
                const nameSection = this.artIni.getSection(rule.name);
                const section = this.applyUnitMapOverrides(rule, this.mapFile, nameSection, imageSection);
                if (section) {
                    const art = ObjectArt.factory(rule.type, rule, this.artIni, section);
                    artMap.set(rule.name, art);
                }
                else {
                    const fallback = !nameSection && !imageSection && this.missingVehicleVoxelArt(rule);
                    if (fallback) artMap.set(rule.name, fallback);
                    else this.logger?.debug(`${ObjectType[rule.type]} "${rule.name}" has no art section "${rule.imageName}"`);
                }
            });
        });
        const animations = [[ObjectType.Animation, this.rules.animationNames]];
        animations.forEach(([type, names]) => {
            const artMap = new Map<string, ObjectArt>();
            this.objectArt.set(type, artMap);
            names.forEach((name: string) => {
                const section = this.artIni.getSection(name);
                if (section) {
                    const rules = new ObjectRules(type, new IniSection(name));
                    const art = new ObjectArt(type, rules as any, section);
                    artMap.set(name, art);
                }
                else {
                    this.logger?.debug(`${ObjectType[type]} "${name}" has no art section`);
                }
            });
        });
    }
    private missingVehicleVoxelArt(rule: any): ObjectArt | undefined {
        const image = rule.imageName;
        // Never second-guess a supplied art section or an alternate-theater
        // declaration. The implicit new-theater SHP prefix is also ambiguous.
        if (rule.type !== ObjectType.Vehicle || !this.resourceExists || rule.alternateTheaterArt ||
            typeof image !== "string" || !/^[a-z0-9_-]+$/i.test(image) || /^[gncy][at]/i.test(image)) {
            return undefined;
        }
        const base = image.toLowerCase();
        if (!this.resourceExists(base + ".vxl") || !this.resourceExists(base + ".hva") ||
            this.resourceExists(base + ".shp")) {
            return undefined;
        }
        // Match the existing empty-art defaults, including the authored
        // isVoxel bit and all gameplay traits. Only rendering consumes this
        // separate marker; do not mutate the actual art INI or synthesize an
        // authored Voxel=yes declaration.
        const art = new ObjectArt(rule.type, rule, new IniSection(rule.name));
        art.missingVehicleVoxelFallback = true;
        return art;
    }
    private applyUnitMapOverrides(rule: any, mapFile: any, nameSection: any, imageSection: any): any {
        if ([ObjectType.Infantry, ObjectType.Vehicle, ObjectType.Aircraft].includes(rule.type) &&
            mapFile?.getSection(rule.name)?.getString("Image") &&
            nameSection) {
            const mergedSection = nameSection.clone();
            imageSection?.entries.forEach((value: any, key: string) => {
                mergedSection.set(key, value);
            });
            this.logger?.debug(`${ObjectType[rule.type]} "${rule.name}": ` +
                `Using merged art sections ${rule.name} and ${rule.imageName}`);
            return mergedSection;
        }
        return imageSection;
    }
}
