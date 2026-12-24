import { INSTALLED_CONTENT_METADATA_VERSION } from "./ContentIdentity";
import { getGameProfile, isGameProfileId, type GameProfileId } from "@/engine/GameProfile";
import { EngineType } from "@/engine/EngineType";

export type PackageProfileIssue = "invalid-record" | "unsupported-schema" | "id-mismatch" |
    "invalid-base" | "invalid-runtime" | "conflicting-runtime" | "base-mismatch" |
    "missing-profile" | "invalid-extensions";

const issueMessages: Record<PackageProfileIssue, string> = {
    "invalid-record": "Invalid installed content metadata",
    "unsupported-schema": "Unsupported installed content metadata version",
    "id-mismatch": "Installed content identity does not match its directory",
    "invalid-base": "Invalid base profile declaration",
    "invalid-runtime": "Unknown or invalid runtime profile declaration",
    "conflicting-runtime": "Conflicting runtime profile declarations",
    "base-mismatch": "The declared base does not support the selected runtime",
    "missing-profile": "Installed content does not declare a runtime or base profile",
    "invalid-extensions": "Invalid extension capability declaration",
};

export class PackageProfileError extends Error {
    constructor(readonly issue: PackageProfileIssue) {
        super(issueMessages[issue]);
        this.name = "PackageProfileError";
    }
}

/** Raw declaration from a package manifest, import options or stored metadata.
 * Unknown runtime values are not silently treated as the retail RA2 runtime. */
export interface PackageProfileDeclaration {
    baseProfile?: unknown;
    runtimeProfile?: unknown;
    /** Historical spelling aliases, not separate engine implementations. */
    profileId?: unknown;
    profile?: unknown;
    /** Data capability declarations only: these do not execute native code. */
    extensions?: unknown;
}

export interface PackageProfileDescriptor {
    baseProfile: "ra2" | "yr";
    runtimeProfile: GameProfileId;
    extensions: readonly string[];
}

export function baseProfileForRuntime(profile: GameProfileId): "ra2" | "yr" {
    const engine = getGameProfile(profile).engine;
    if (engine === EngineType.RedAlert2) return "ra2";
    if (engine === EngineType.YurisRevenge) return "yr";
    throw new PackageProfileError("invalid-runtime");
}

/** Only explicitly defined fields override lower priority import declarations. */
export function mergePackageProfileDeclarations(...layers: (PackageProfileDeclaration | undefined)[]): PackageProfileDeclaration {
    const result: PackageProfileDeclaration = {};
    const keys = ["baseProfile", "runtimeProfile", "profileId", "profile", "extensions"] as const;
    for (const layer of layers) {
        for (const key of keys) {
            if (layer?.[key] !== undefined) result[key] = layer[key];
        }
    }
    return result;
}

/** SDK [General] is optional for legacy packages; these fields are app-specific,
 * data-only metadata and are not claims of native extension compatibility. */
export function readPackageProfileDeclaration(section?: { get(key: string): unknown }): PackageProfileDeclaration {
    const extensions = section?.get("Extensions");
    const names = typeof extensions === "string" ? (extensions.trim() ? extensions.split(",") : []) :
        Array.isArray(extensions) ? extensions.flatMap(value =>
            typeof value === "string" ? value.split(",") : [value]) : extensions;
    return {
        baseProfile: section?.get("BaseProfile"),
        runtimeProfile: section?.get("RuntimeProfile"),
        profileId: section?.get("ProfileId"),
        profile: section?.get("Profile"),
        extensions: names,
    };
}

function normalizedName(value: unknown): string | undefined {
    return typeof value === "string" ? value.trim().toLocaleLowerCase("en-US") : undefined;
}

/** Filename detection is a fallback only at initial import. An already
 * installed record must carry a valid explicit runtime/base declaration. */
export function resolvePackageProfile(
    declaration: PackageProfileDeclaration, detectedProfile?: GameProfileId,
): PackageProfileDescriptor {
    let declaredBase: "ra2" | "yr" | undefined;
    if (declaration.baseProfile !== undefined) {
        const value = normalizedName(declaration.baseProfile);
        if (value !== "ra2" && value !== "yr") throw new PackageProfileError("invalid-base");
        declaredBase = value;
    }
    const runtimeInputs = [declaration.runtimeProfile, declaration.profileId, declaration.profile]
        .filter(value => value !== undefined);
    const runtimes: GameProfileId[] = [];
    for (const input of runtimeInputs) {
        const value = normalizedName(input);
        if (!value || !isGameProfileId(value)) throw new PackageProfileError("invalid-runtime");
        runtimes.push(value);
    }
    if (new Set(runtimes).size > 1) throw new PackageProfileError("conflicting-runtime");
    const runtimeProfile = runtimes[0] ??
        (declaredBase !== undefined
            ? detectedProfile && baseProfileForRuntime(detectedProfile) === declaredBase
                ? detectedProfile : declaredBase
            : detectedProfile);
    if (!runtimeProfile) throw new PackageProfileError("missing-profile");
    const requiredBase = baseProfileForRuntime(runtimeProfile);
    if (declaredBase === "ra2" && requiredBase === "yr") throw new PackageProfileError("base-mismatch");
    // A package can deliberately require YR assets while using the RA2 runtime;
    // never weaken the minimum base required by a runtime.
    const baseProfile = declaredBase ?? requiredBase;

    const extensions = new Set<string>();
    const intrinsic = getGameProfile(runtimeProfile).extensionRuntime;
    if (intrinsic) extensions.add(intrinsic);
    if (declaration.extensions !== undefined) {
        if (!Array.isArray(declaration.extensions) || declaration.extensions.length > 64)
            throw new PackageProfileError("invalid-extensions");
        for (const extension of declaration.extensions) {
            const value = normalizedName(extension);
            if (!value || !/^[a-z0-9][a-z0-9_.-]{0,79}$/.test(value))
                throw new PackageProfileError("invalid-extensions");
            extensions.add(value);
        }
    }
    return { baseProfile, runtimeProfile, extensions: [...extensions] };
}

export function resolveInstalledPackageProfile(metadata: unknown, directoryId: string): PackageProfileDescriptor {
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
        throw new PackageProfileError("invalid-record");
    const record = metadata as Record<string, unknown>;
    if (record.schemaVersion !== INSTALLED_CONTENT_METADATA_VERSION)
        throw new PackageProfileError("unsupported-schema");
    if (!/^[a-z0-9_-]+$/i.test(directoryId) || typeof record.id !== "string" || record.id.toLocaleLowerCase("en-US") !== directoryId.toLocaleLowerCase("en-US"))
        throw new PackageProfileError("id-mismatch");
    if (typeof record.name !== "string" || !record.name.trim())
        throw new PackageProfileError("invalid-record");
    return resolvePackageProfile(record);
}
