import { describe, expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import {
    parseAresParticleSystemRules,
    parseAresParticleTypeRules,
    resolveAresParticleSystems,
} from "@/extensions/ares/AresParticleSystems";

describe("Ares ParticleSystem rule registry", () => {
    test("parses ParticleSystem -> Particle -> Image relationships", () => {
        const ini = new IniFile(`
[ParticleSystems]
0=SmallGreySSys
1=SparkSys

[Particles]
0=SmallGreySmoke
1=Spark

[SmallGreySSys]
HoldsWhat=SmallGreySmoke
BehavesLike=Smoke
ParticleCap=7
SpawnFrames=10
Slowdown=.0025
SpawnCutoff=13
SpawnTranslucencyCutoff=12

[SparkSys]
HoldsWhat=Spark
BehavesLike=Spark
ParticleCap=6
SpawnSparkPercentage=.2
SparkSpawnFrames=5
SpawnDirection=0,0,60
Lifetime=20

[SmallGreySmoke]
Image=SGRYSMK1
Palette=gas.pal
DamageRange=2.5
Velocity=9.0
Deacc=.05
BehavesLike=Smoke

[Spark]
BehavesLike=Spark
MaxEC=500
StartStateAI=1
EndStateAI=28
NextParticle=SparkThin
ColorList=(255,255,255),(200,200,80)
`);

        const particles = parseAresParticleTypeRules(ini);
        const systems = parseAresParticleSystemRules(ini, particles);
        expect(systems.get("smallgreyssys")).toMatchObject({
            id: "SmallGreySSys",
            holdsWhat: "SmallGreySmoke",
            behavesLike: "Smoke",
            particleCap: 7,
            spawnFrames: 10,
            slowdown: 0.0025,
            spawnCutoff: 13,
            spawnTranslucencyCutoff: 12,
            particle: {
                id: "SmallGreySmoke",
                image: "SGRYSMK1",
                palette: "gas.pal",
                damageRange: 2.5,
                velocity: 9,
                deacc: 0.05,
            },
        });
        expect(systems.get("sparksys")?.particle).toMatchObject({
            startStateAI: 1,
            endStateAI: 28,
            nextParticle: "SparkThin",
        });
        expect(systems.get("sparksys")?.particle?.colorList).toEqual([
            [255, 255, 255],
            [200, 200, 80],
        ]);
        expect(systems.get("sparksys")).toMatchObject({
            sparkSpawnFrames: 5,
            spawnSparkPercentage: 0.2,
            spawnDirection: [0, 0, 60],
            lifetime: 20,
        });
    });

    test("registers NextParticle definitions even when omitted from the index", () => {
        const ini = new IniFile(`
[Particles]
0=Cloud
[Cloud]
BehavesLike=Gas
NextParticle=ThinCloud
[ThinCloud]
BehavesLike=Gas
MaxEC=20
`);
        const particles = parseAresParticleTypeRules(ini);
        expect(particles.get("thincloud")).toMatchObject({ id: "ThinCloud", behavesLike: "Gas", maxEC: 20 });
    });

    test("resolves authored IDs case-insensitively and preserves missing definitions", () => {
        const systems = new Map([
            ["smokesys", { id: "SmokeSys", behavesLike: "Smoke" }],
        ]);
        expect(resolveAresParticleSystems(["SMOKESYS", "MissingSys"], systems)).toEqual([
            { id: "SmokeSys", behavesLike: "Smoke" },
            { id: "MissingSys" },
        ]);
    });
});
