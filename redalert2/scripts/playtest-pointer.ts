import type { Page } from "@playwright/test";

interface LogicalViewportPoint {
    x: number;
    y: number;
    viewportX: number;
    viewportY: number;
}
interface PointerPosition {
    x: number;
    y: number;
}

/** Playwright absolute mouse motion is not physical relative motion under
 * pointer lock. Use the browser's standard pointer unlock (the native Escape
 * equivalent) before each absolute move, without changing the in-game cursor,
 * disabling user lock mode, or injecting a command. The game can request lock
 * again on the next physical click. Confirm the game's actual logical cursor
 * before a real mouse down/up; never use a previously projected coordinate
 * blindly with CSS-scaled canvas.
 */
export async function clickLogicalViewportPoint(
    page: Page,
    point: LogicalViewportPoint,
    button: "left" | "right" = "left",
    readPointer: () => PointerPosition | undefined = ()=>(window as any).__ra2debug?.gameScreen?.pointer?.getPosition?.(),
) {
    const wasLocked = await page.evaluate(()=>{
        if (!document.pointerLockElement) return false;
        document.exitPointerLock();
        return true;
    });
    await page.waitForFunction(()=>!document.pointerLockElement,undefined,{timeout:5000,polling:50});
    // Ensure a genuine motion event even if last Playwright position equals
    // this point and Chromium reset its virtual position on pointer unlock.
    await page.mouse.move(point.x > 1 ? point.x - 1 : point.x + 1, point.y);
    await page.mouse.move(point.x,point.y);
    const actual=await page.evaluate(readPointer);
    const lockedBeforeDown=await page.evaluate(()=>!!document.pointerLockElement);
    if(lockedBeforeDown||!actual||Math.abs(actual.x-point.viewportX)>2||Math.abs(actual.y-point.viewportY)>2)
        throw Error("Actual pointer did not reach intended logical viewport point: "+JSON.stringify({point,actual,wasLocked,lockedBeforeDown}));
    await page.mouse.down({button});
    await page.mouse.up({button});
    return {wasLocked,lockedBeforeDown,actual,expected:{x:point.viewportX,y:point.viewportY}};
}
