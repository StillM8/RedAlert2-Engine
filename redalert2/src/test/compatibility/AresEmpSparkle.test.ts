import { describe, expect, test } from "bun:test";
import { resolveAresEmpSparkleAnimation } from "@/extensions/ares/AresEMP";

/**
 * The Ares EMP sparkle animation.
 *
 * Antares plays a sparkle over a unit while it is under the effects of an
 * EMP. The type names its own animation; the general rules provide the
 * fallback.
 */
describe("Ares EMP sparkle", () => {
    test("the type's own animation wins", () => {
        expect(resolveAresEmpSparkleAnimation("MYSPA", "GLOBAL")).toBe("MYSPA");
    });

    test("the general setting is the fallback", () => {
        expect(resolveAresEmpSparkleAnimation(undefined, "GLOBAL")).toBe("GLOBAL");
        expect(resolveAresEmpSparkleAnimation("", "GLOBAL")).toBe("GLOBAL");
    });

    test("a type without an animation does not fall through to the global one when it is blank", () => {
        expect(resolveAresEmpSparkleAnimation("   ", "GLOBAL")).toBe("GLOBAL");
    });

    test("no animation at all means no sparkle, as the retail game does", () => {
        expect(resolveAresEmpSparkleAnimation(undefined, undefined)).toBeUndefined();
        expect(resolveAresEmpSparkleAnimation("", "")).toBeUndefined();
        expect(resolveAresEmpSparkleAnimation("  ", "  ")).toBeUndefined();
    });

    test("explicit none opts out instead of looking up art or falling through to the general setting", () => {
        expect(resolveAresEmpSparkleAnimation(" nOnE ", "GLOBAL")).toBeUndefined();
        expect(resolveAresEmpSparkleAnimation(undefined, " NONE ")).toBeUndefined();
        expect(resolveAresEmpSparkleAnimation("MYSPA", "none")).toBe("MYSPA");
    });

    test("the authored case is kept, because the animation name is a file name", () => {
        expect(resolveAresEmpSparkleAnimation("MySparkle", undefined)).toBe("MySparkle");
    });
});
