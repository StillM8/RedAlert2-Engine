// Run only in a fresh macOS QA account. Launch the installed copy with
// LaunchServices (not a CLI look-alike) and observe its native window. No
// screen recording, Accessibility permission, event injection or data import.
import AppKit
import CoreGraphics
import MachO

func fail(_ reason: String) -> Never {
    FileHandle.standardError.write(Data((reason + "\n").utf8))
    exit(1)
}
guard CommandLine.arguments.count == 2 else { fail("Expected path to installed app") }
let url = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
let id = "io.stillm8.rtsengine.desktop"
guard Bundle(url: url)?.bundleIdentifier == id else { fail("Wrong application") }
guard NSRunningApplication.runningApplications(withBundleIdentifier: id).isEmpty
else { fail("Quit the engine before the native smoke test") }
let config = NSWorkspace.OpenConfiguration()
config.activates = true
config.createsNewApplicationInstance = true
var app: NSRunningApplication?
var launchError: String?
NSWorkspace.shared.openApplication(at: url, configuration: config) { candidate, error in
    if let error = error { launchError = error.localizedDescription }
    app = candidate
}
func pump() { RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.15)) }
let deadline = Date(timeIntervalSinceNow: 40)
while app == nil && launchError == nil && Date() < deadline { pump() }
if let error = launchError { fail("LaunchServices: " + error) }
guard let own = app else { fail("LaunchServices did not return a running app") }
guard own.bundleURL?.resolvingSymlinksInPath().standardizedFileURL == url.resolvingSymlinksInPath().standardizedFileURL
else { fail("LaunchServices did not open the mounted-image copy") }
func finish(_ problem: String?) {
    if !own.isTerminated {
        _ = own.terminate()
        let stop = Date(timeIntervalSinceNow: 6)
        while !own.isTerminated && Date() < stop { pump() }
        if !own.isTerminated {
            _ = own.forceTerminate()
            fail(problem ?? "Application did not quit normally")
        }
    }
    if let problem = problem { fail(problem) }
}
guard own.executableArchitecture == Int(CPU_TYPE_ARM64) else {
    finish("Launched process is not native ARM64")
    exit(1)
}
func hasWindow() -> Bool {
    guard !own.isTerminated,
        let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                                                  kCGNullWindowID) as? [[String: Any]] else { return false }
    return windows.contains { w in
        guard (w[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value == own.processIdentifier,
              (w[kCGWindowLayer as String] as? NSNumber)?.intValue == 0,
              let bounds = w[kCGWindowBounds as String] as? [String: NSNumber],
              let width = bounds["Width"], let height = bounds["Height"] else { return false }
        return width.doubleValue >= 640 && height.doubleValue >= 400
    }
}
let windowDeadline = Date(timeIntervalSinceNow: 45)
var visibleSince: Date?
while Date() < windowDeadline && !own.isTerminated {
    if hasWindow() {
        if let since = visibleSince, Date().timeIntervalSince(since) >= 5 { break }
        if visibleSince == nil { visibleSince = Date() }
    } else { visibleSince = nil }
    pump()
}
let ok = !own.isTerminated && hasWindow() && (visibleSince.map { Date().timeIntervalSince($0) >= 5 } ?? false)
finish(ok ? nil : "No stable visible native game window; a GUI session is required")
print("Native ARM64 process opened a visible game window for five seconds and quit normally.")
