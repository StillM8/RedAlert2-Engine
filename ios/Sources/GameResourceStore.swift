import Foundation

/// Owns the user-selected game files for the iOS shell. The web engine reads
/// this directory through the app's same-origin `gameres/` URL mount.
enum GameResourceStore {
    struct ImportedFile: Codable {
        let path: String
        let size: Int64
    }

    struct ImportProgress {
        enum Phase: String {
            case scanning
            case copying
        }

        let phase: Phase
        let copiedBytes: Int64
        let totalBytes: Int64
        let copiedFiles: Int
        let totalFiles: Int
    }

    private static let requiredBaseFiles: Set<String> = [
        "language.mix",
        "multi.mix",
        "ra2.mix",
    ]
    private static let maxFileCount = 100_000
    private static let maxFileBytes: Int64 = 2 * 1024 * 1024 * 1024
    private static let maxTotalBytes: Int64 = 8 * 1024 * 1024 * 1024
    private static let maxPathDepth = 64
    private static let maxPathSegmentBytes = 255

    static var directory: URL {
        let applicationSupport = FileManager.default.urls(
            for: .applicationSupportDirectory,
            in: .userDomainMask
        )[0]
        return applicationSupport
            .appendingPathComponent("RA2", isDirectory: true)
            .appendingPathComponent("GameRes", isDirectory: true)
    }

    static func importFolder(
        _ selectedURL: URL,
        onProgress: (ImportProgress) -> Void = { _ in }
    ) throws {
        guard selectedURL.startAccessingSecurityScopedResource() else {
            throw importError("Could not access the selected folder. Make it available in Files and try again.")
        }
        defer { selectedURL.stopAccessingSecurityScopedResource() }

        let coordinator = NSFileCoordinator(filePresenter: nil)
        var coordinationError: NSError?
        var importError: Error?
        coordinator.coordinate(
            readingItemAt: selectedURL,
            options: [.withoutChanges],
            error: &coordinationError
        ) { coordinatedURL in
            do {
                try importCoordinatedFolder(coordinatedURL, onProgress: onProgress)
            } catch {
                importError = error
            }
        }
        if let importError { throw importError }
        if let coordinationError { throw coordinationError }
    }

    /// Resolve an interrupted two-rename commit before the WebView exposes the
    /// imported-resource mount. A fully committed destination wins; otherwise
    /// restore the newest previous installation before removing abandoned
    /// staging directories.
    static func recoverInterruptedImport() {
        let fileManager = FileManager.default
        let destination = directory
        let parent = destination.deletingLastPathComponent()
        guard let entries = try? fileManager.contentsOfDirectory(
            at: parent,
            includingPropertiesForKeys: [.contentModificationDateKey, .isDirectoryKey],
            options: []
        ) else { return }

        let backups = entries
            .filter { $0.lastPathComponent.hasPrefix(".gameres-previous-") }
            .sorted {
                let left = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                let right = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                return left > right
            }
        var backupToPreserve: String?
        if !fileManager.fileExists(atPath: destination.path), let previous = backups.first {
            do {
                try fileManager.moveItem(at: previous, to: destination)
                NSLog("[RA2] Restored the previous game-resource import after an interrupted commit")
            } catch {
                NSLog("[RA2] Could not restore the previous game-resource import: %@", error.localizedDescription)
                backupToPreserve = previous.path
            }
        }

        for entry in entries where entry.lastPathComponent.hasPrefix(".gameres-importing-") {
            try? fileManager.removeItem(at: entry)
        }
        for backup in backups where backup.path != backupToPreserve && fileManager.fileExists(atPath: backup.path) {
            try? fileManager.removeItem(at: backup)
        }
    }

    private static func importCoordinatedFolder(
        _ sourceURL: URL,
        onProgress: (ImportProgress) -> Void
    ) throws {
        let fileManager = FileManager.default
        var isDirectory: ObjCBool = false
        guard fileManager.fileExists(atPath: sourceURL.path, isDirectory: &isDirectory), isDirectory.boolValue else {
            throw importError("The selected item is not a folder")
        }

        // Fail before copying if the provider already exposes unsafe paths or
        // a folder larger than the app's import limit. The staged copy is
        // checked again after it completes to catch source changes mid-import.
        onProgress(ImportProgress(
            phase: .scanning,
            copiedBytes: 0,
            totalBytes: 0,
            copiedFiles: 0,
            totalFiles: 0
        ))
        let sourceFiles = try collectFiles(in: sourceURL)
        try validate(sourceFiles)

        let destination = directory
        let parent = destination.deletingLastPathComponent()
        try fileManager.createDirectory(at: parent, withIntermediateDirectories: true)
        var parentValues = URLResourceValues()
        parentValues.isExcludedFromBackup = true
        var mutableParent = parent
        try? mutableParent.setResourceValues(parentValues)

        let staging = parent.appendingPathComponent(".gameres-importing-\(UUID().uuidString)", isDirectory: true)
        try fileManager.createDirectory(at: staging, withIntermediateDirectories: true)
        defer { try? fileManager.removeItem(at: staging) }

        let totalBytes = sourceFiles.reduce(Int64(0)) { $0 + $1.size }
        var copiedBytes: Int64 = 0
        var copiedFiles = 0
        var lastProgressAt = Date.distantPast
        onProgress(ImportProgress(
            phase: .copying,
            copiedBytes: copiedBytes,
            totalBytes: totalBytes,
            copiedFiles: copiedFiles,
            totalFiles: sourceFiles.count
        ))
        for sourceFile in sourceFiles {
            let sourceFileURL = url(for: sourceFile.path, under: sourceURL)
            let targetFileURL = url(for: sourceFile.path, under: staging)
            try fileManager.createDirectory(
                at: targetFileURL.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            try copyFile(from: sourceFileURL, to: targetFileURL) { chunkBytes in
                copiedBytes += chunkBytes
                let now = Date()
                guard now.timeIntervalSince(lastProgressAt) >= 0.25 else { return }
                lastProgressAt = now
                onProgress(ImportProgress(
                    phase: .copying,
                    copiedBytes: copiedBytes,
                    totalBytes: totalBytes,
                    copiedFiles: copiedFiles,
                    totalFiles: sourceFiles.count
                ))
            }
            copiedFiles += 1
            let now = Date()
            if now.timeIntervalSince(lastProgressAt) >= 0.25 || copiedFiles == sourceFiles.count {
                lastProgressAt = now
                onProgress(ImportProgress(
                    phase: .copying,
                    copiedBytes: copiedBytes,
                    totalBytes: totalBytes,
                    copiedFiles: copiedFiles,
                    totalFiles: sourceFiles.count
                ))
            }
        }

        var files = try collectFiles(in: staging)
        try normalizeRoot(in: staging, files: &files)
        files = try collectFiles(in: staging)
        try validate(files)

        let rootFiles = Set(files
            .filter { !$0.path.contains("/") }
            .map { $0.path.lowercased() })
        let missingFiles = requiredBaseFiles.subtracting(rootFiles).sorted()
        guard missingFiles.isEmpty else {
            throw importError(
                "This folder does not contain a complete Red Alert 2 / Yuri's Revenge installation. Missing: " +
                missingFiles.joined(separator: ", ")
            )
        }

        let manifestWithGeneration = try JSONSerialization.data(
            withJSONObject: [
                "generation": UUID().uuidString,
                "files": files.sorted { $0.path < $1.path }.map { ["path": $0.path, "size": $0.size] as [String: Any] },
            ],
            options: [.prettyPrinted, .sortedKeys]
        )
        try manifestWithGeneration.write(to: staging.appendingPathComponent("manifest.json"), options: .atomic)
        try commit(staging: staging, destination: destination)
        NSLog("[RA2] Imported %d game files (%lld bytes)", files.count, files.reduce(Int64(0)) { $0 + $1.size })
    }

    private static func url(for relativePath: String, under root: URL) -> URL {
        relativePath.split(separator: "/").reduce(root) { current, segment in
            current.appendingPathComponent(String(segment))
        }
    }

    private static func copyFile(
        from source: URL,
        to destination: URL,
        onBytesCopied: (Int64) -> Void
    ) throws {
        guard FileManager.default.createFile(atPath: destination.path, contents: nil) else {
            throw importError("Could not create imported game file: \(destination.lastPathComponent)")
        }
        let input = try FileHandle(forReadingFrom: source)
        let output = try FileHandle(forWritingTo: destination)
        defer {
            try? input.close()
            try? output.close()
        }
        while let chunk = try input.read(upToCount: 1024 * 1024), !chunk.isEmpty {
            try output.write(contentsOf: chunk)
            onBytesCopied(Int64(chunk.count))
        }
    }

    private static func collectFiles(in root: URL) throws -> [ImportedFile] {
        var enumerationError: Error?
        guard let enumerator = FileManager.default.enumerator(
            at: root,
            includingPropertiesForKeys: [.isDirectoryKey, .isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey],
            options: [],
            errorHandler: { _, error in
                enumerationError = error
                return false
            }
        ) else {
            throw importError("Could not read the selected folder")
        }

        var files: [ImportedFile] = []
        for case let url as URL in enumerator {
            let relativePath = String(url.path.dropFirst(root.path.count + 1))
            if isMetadataJunk(url.lastPathComponent) {
                if (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true {
                    enumerator.skipDescendants()
                }
                continue
            }
            if relativePath.caseInsensitiveCompare("manifest.json") == .orderedSame {
                continue
            }
            let values = try url.resourceValues(forKeys: [.isDirectoryKey, .isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
            guard values.isSymbolicLink != true else {
                throw importError("The selected folder contains a symbolic link: \(relativePath)")
            }
            if values.isDirectory == true { continue }
            guard values.isRegularFile == true else { continue }
            try validatePath(relativePath)
            let size = Int64(values.fileSize ?? 0)
            guard size <= maxFileBytes else {
                throw importError("Imported file is too large: \(relativePath)")
            }
            files.append(ImportedFile(path: relativePath, size: size))
            guard files.count <= maxFileCount else {
                throw importError("The selected folder contains too many files")
            }
        }
        if let enumerationError {
            throw importError("Could not read a file from the selected folder: \(enumerationError.localizedDescription)")
        }
        return files
    }

    private static func normalizeRoot(in root: URL, files: inout [ImportedFile]) throws {
        let rootNames = Set(files.filter { !$0.path.contains("/") }.map { $0.path.lowercased() })
        if requiredBaseFiles.isSubset(of: rootNames) { return }

        var candidateCounts: [String: Int] = [:]
        for file in files {
            let name = file.path.split(separator: "/").last.map(String.init)?.lowercased() ?? ""
            guard requiredBaseFiles.contains(name) else { continue }
            let parent = (file.path as NSString).deletingLastPathComponent
            if !parent.isEmpty { candidateCounts[parent, default: 0] += 1 }
        }
        guard let candidate = candidateCounts.max(by: { $0.value < $1.value }), candidate.value >= 3 else { return }

        let prefix = candidate.key + "/"
        for file in files where file.path.hasPrefix(prefix) {
            let source = root.appendingPathComponent(file.path)
            let flattenedPath = String(file.path.dropFirst(prefix.count))
            try validatePath(flattenedPath)
            let destination = root.appendingPathComponent(flattenedPath)
            guard !FileManager.default.fileExists(atPath: destination.path) else {
                throw importError("Duplicate file while normalizing the selected folder: \(flattenedPath)")
            }
            try FileManager.default.createDirectory(
                at: destination.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            try FileManager.default.moveItem(at: source, to: destination)
        }
        try? FileManager.default.removeItem(at: root.appendingPathComponent(candidate.key))
    }

    private static func validate(_ files: [ImportedFile]) throws {
        var paths = Set<String>()
        var totalBytes: Int64 = 0
        for file in files {
            try validatePath(file.path)
            let key = file.path.lowercased()
            guard paths.insert(key).inserted else {
                throw importError("The selected folder contains case-insensitive duplicate paths: \(file.path)")
            }
            totalBytes += file.size
            guard totalBytes <= maxTotalBytes else {
                throw importError("The selected folder exceeds the 8 GiB import limit")
            }
        }
    }

    private static func validatePath(_ path: String) throws {
        let segments = path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        guard !segments.isEmpty,
              segments.count <= maxPathDepth,
              segments.allSatisfy({
                  !$0.isEmpty && $0 != "." && $0 != ".." &&
                  !$0.contains("\\") && !$0.contains(":") && !$0.contains("\0") &&
                  $0.utf8.count <= maxPathSegmentBytes
              }) else {
            throw importError("The selected folder contains an unsafe file path")
        }
    }

    private static func isMetadataJunk(_ filename: String) -> Bool {
        filename == ".DS_Store" || filename.hasPrefix("._")
    }

    private static func commit(staging: URL, destination: URL) throws {
        let fileManager = FileManager.default
        let backup = destination.deletingLastPathComponent()
            .appendingPathComponent(".gameres-previous-\(UUID().uuidString)", isDirectory: true)
        let hadPrevious = fileManager.fileExists(atPath: destination.path)
        if hadPrevious { try fileManager.moveItem(at: destination, to: backup) }
        do {
            try fileManager.moveItem(at: staging, to: destination)
        } catch {
            if hadPrevious, !fileManager.fileExists(atPath: destination.path) {
                try? fileManager.moveItem(at: backup, to: destination)
            }
            throw error
        }
        if hadPrevious { try? fileManager.removeItem(at: backup) }
    }

    private static func importError(_ message: String) -> NSError {
        NSError(domain: "io.stillm8.rtsengine.gameres", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }
}
