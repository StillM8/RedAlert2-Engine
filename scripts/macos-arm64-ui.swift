// Opt-in maintainer QA, not bundled in the app. Read only the game app's
// windows. No screen capture, field values, system-wide keystrokes, debug
// bridge, network, TCC modifications, asset path access, or arbitrary clicks.
import AppKit
import ApplicationServices
import CoreGraphics
import MachO

struct Failure: Error { let reason: String; init(_ s: String) { reason = s } }
let id = "io.stillm8.rtsengine.desktop"
guard CommandLine.arguments.count == 3 else { exit(2) }
let target = URL(fileURLWithPath: CommandLine.arguments[1]).resolvingSymlinksInPath().standardizedFileURL
let map = CommandLine.arguments[2]
let buttonLabels = ["Select folder...", "Select archive...", "Skirmish", "Load Game", "Start Game", "Choose Map", "Save Game", "Abort Mission", "Resume Mission", "Quit"]
let textLabels = ["Locate original game assets", "Game saved", "Victory!", "Defeat!", "Map: " + map, "Kills", "Losses", "Match abandoned"]
func normal(_ s: String) -> String {
    return s.replacingOccurrences(of: "…", with: "...").split(whereSeparator: { $0.isWhitespace }).joined(separator: " ").lowercased()
}
func pump(_ t: Double = 0.1) { RunLoop.current.run(until: Date(timeIntervalSinceNow: t)) }
func must(_ valid: Bool, _ reason: String) throws { if !valid { throw Failure(reason) } }
func attr(_ e: AXUIElement, _ k: String) -> CFTypeRef? {
    var x: CFTypeRef?
    return AXUIElementCopyAttributeValue(e, k as CFString, &x) == .success ? x : nil
}
func str(_ e: AXUIElement, _ k: String) -> String { (attr(e,k) as? String) ?? "" }
func children(_ e: AXUIElement, _ k: String) -> [AXUIElement] { (attr(e,k) as? [AXUIElement]) ?? [] }
func enabled(_ e: AXUIElement) -> Bool { (attr(e,"AXEnabled") as? NSNumber)?.boolValue != false }

var instance: NSRunningApplication?
func terminateOwn() throws {
    guard let own = instance else { return }
    if own.isTerminated { instance = nil; return }
    // Keep track of our exact PID if a normal quit fails; EOF cleanup gets
    // another chance rather than discarding the handle to a still-running app.
    try must(own.terminate(), "LaunchServices refused to quit the test application")
    let deadline = Date(timeIntervalSinceNow: 12)
    while !own.isTerminated && Date() < deadline { pump() }
    if !own.isTerminated {
        _ = own.forceTerminate()
        throw Failure("Game did not quit normally")
    }
    instance = nil
}
func start() throws -> [String:Any] {
    try must(AXIsProcessTrusted(), "Accessibility not approved in this QA session; no permission change was attempted")
    try must(Bundle(url:target)?.bundleIdentifier == id, "Unexpected installed app")
    try must(instance == nil && NSRunningApplication.runningApplications(withBundleIdentifier:id).isEmpty, "Another game instance is running")
    let cfg = NSWorkspace.OpenConfiguration(); cfg.activates = true; cfg.createsNewApplicationInstance = true
    var launched: NSRunningApplication?
    var problem: Error?
    NSWorkspace.shared.openApplication(at:target, configuration:cfg) { app, error in launched = app; problem = error }
    let deadline = Date(timeIntervalSinceNow: 45)
    while launched == nil && problem == nil && Date() < deadline { pump() }
    guard let own = launched, !own.isTerminated else { throw Failure("LaunchServices could not start the installed app") }
    try must(own.bundleURL?.resolvingSymlinksInPath().standardizedFileURL == target, "LaunchServices returned another binary")
    instance = own
    try must(own.executableArchitecture == Int(CPU_TYPE_ARM64), "Process was not native arm64")
    return ["pid":Int(own.processIdentifier)]
}
struct View {
    var web = false
    var buttons: Set<String> = []
    var text: Set<String> = []
    var rows: [String] = []
    var targets: [String:[AXUIElement]] = [:]
    var cancelTargets: [AXUIElement] = []
    var errorTargets: [AXUIElement] = []
    var panelCount = 0
}
struct NativeDialog {
    var cancel: [AXUIElement] = []
    var open = false
    var missing = false
    var ok: [AXUIElement] = []
}
func inspect() throws -> View {
    guard let own = instance, !own.isTerminated else { throw Failure("The installed game exited unexpectedly") }
    let visible = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                    kCGNullWindowID) as? [[String:Any]])?.contains { w in
        guard (w[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value == own.processIdentifier,
              (w[kCGWindowLayer as String] as? NSNumber)?.intValue == 0,
              let b = w[kCGWindowBounds as String] as? [String:NSNumber] else { return false }
        return (b["Width"]?.doubleValue ?? 0) >= 640 && (b["Height"]?.doubleValue ?? 0) >= 400
    } ?? false
    if !visible { return View() }
    let root = AXUIElementCreateApplication(own.processIdentifier)
    AXUIElementSetMessagingTimeout(root, 1.0)
    var view = View(), dialogs = [NativeDialog]()
    var queue = children(root, "AXWindows").map { ($0, false, -1, 0) }
    var visited = Set<AXUIElement>()
    var i = 0
    while i < queue.count {
        let (e, inheritedWeb, inheritedDialog, depth) = queue[i]; i += 1
        if !visited.insert(e).inserted { continue }
        if (attr(e, "AXHidden") as? NSNumber)?.boolValue == true { continue }
        let role = str(e, "AXRole")
        let inWeb = inheritedWeb || role == "AXWebArea"
        if inWeb { view.web = true }
        var dialog = inheritedDialog
        if !inWeb && (role == "AXSheet" || (role == "AXWindow" && (["AXDialog","AXSystemDialog","AXSystemFloatingWindow"].contains(str(e, "AXSubrole")) || str(e, "AXTitle") == "Select your Red Alert 2 / Yuri's Revenge folder"))) {
            if dialog < 0 { dialog = dialogs.count; dialogs.append(NativeDialog()) }
        }
        if role == "AXButton" {
            let names = [str(e, "AXTitle"), str(e, "AXDescription")].map(normal)
            if inWeb && enabled(e) {
                for n in buttonLabels where names.contains(normal(n)) {
                    view.buttons.insert(n); view.targets[n, default:[]].append(e)
                }
            } else if !inWeb && dialog >= 0 {
                if names.contains("ok") && enabled(e) { dialogs[dialog].ok.append(e) }
                if names.contains("cancel") && enabled(e) { dialogs[dialog].cancel.append(e) }
                if !Set(names).isDisjoint(with: ["open","choose","select","choose folder","select folder"]) { dialogs[dialog].open = true }
            }
        } else if !inWeb && dialog >= 0 && role == "AXStaticText" {
            // Read only labels of this app's alert/panel, and expose one
            // Boolean, never the text. File lists below are skipped entirely.
            let n = normal(str(e, "AXValue") + " " + str(e, "AXTitle"))
            if ["not a complete red alert 2", "missing:", "language.mix", "multi.mix", "ra2.mix"].allSatisfy({ n.contains($0) }) { dialogs[dialog].missing = true }
        } else if inWeb && (role == "AXStaticText" || role == "AXHeading") {
            // Text-field contents and native filesystem labels are never read.
            let names = Set([str(e, "AXValue"), str(e, "AXTitle"), str(e, "AXDescription")])
            for n in textLabels where names.contains(where:{ normal($0) == normal(n) }) { view.text.insert(n) }
            if let row = names.first(where: { $0.hasPrefix("[SAVE] ") && $0.count <= 160 }) { view.rows.append(row) }
        }
        // A native file list may contain personal names: never traverse it.
        if !inWeb && ["AXList","AXTable","AXBrowser","AXOutline","AXMenuBar"].contains(role) { continue }
        try must(depth < 48 && i < 3000, "Accessibility tree exceeded the local probe bound")
        let kids = children(e, "AXChildren")
        try must(queue.count + kids.count <= 10000, "Accessibility tree too large")
        queue.append(contentsOf: kids.map { ($0, inWeb, dialog, depth + 1) })
    }
    for d in dialogs where d.open && d.cancel.count == 1 {
        view.panelCount += 1; view.cancelTargets.append(d.cancel[0])
    }
    for d in dialogs where d.missing && d.ok.count == 1 { view.errorTargets.append(d.ok[0]) }
    return view
}
func command(_ key: String) throws -> [String:Any] {
    if key == "start" { return try start() }
    if key == "quit" { try terminateOwn(); return ["ok":true] }
    let v = try inspect()
    if key == "sample" {
        return ["web":v.web, "panel":v.panelCount > 0, "missing_originals":v.errorTargets.count == 1, "buttons":v.buttons.sorted(), "text":v.text.sorted(), "rows":v.rows]
    }
    let actions = ["folder":"Select folder...", "skirmish":"Skirmish", "load":"Load Game", "save":"Save Game", "resume":"Resume Mission", "abort-match":"Abort Mission", "confirm-quit-match":"Quit"]
    let candidates: [AXUIElement]
    if key == "cancel-folder" {
        try must(v.panelCount == 1, "Expected exactly one native folder picker")
        candidates = v.cancelTargets
    } else if key == "dismiss-import-error" {
        candidates = v.errorTargets
    } else {
        guard let label = actions[key], v.web, v.panelCount == 0 else { throw Failure("No allowed game control") }
        candidates = v.targets[label] ?? []
    }
    try must(candidates.count == 1, "Expected exactly one enabled requested control")
    try must(AXUIElementPerformAction(candidates[0], kAXPressAction as CFString) == .success, "Visible control rejected AXPress")
    return ["ok":true]
}
func emit(_ obj: [String:Any]) {
    guard let bytes = try? JSONSerialization.data(withJSONObject:obj) else { exit(2) }
    FileHandle.standardOutput.write(bytes); FileHandle.standardOutput.write(Data([10]))
}
while let input = readLine() {
    do { emit(try command(input)) }
    catch let e as Failure { emit(["error":e.reason]); break }
    catch { emit(["error":"Native operation failed"]); break }
}
do { try terminateOwn() } catch { exit(1) }
