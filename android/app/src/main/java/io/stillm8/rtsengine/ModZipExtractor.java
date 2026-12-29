package io.stillm8.rtsengine;

import java.io.*;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.*;
import java.util.zip.*;

/**
 * Bounded, private staging for an ordered set of Android mod ZIPs.
 * Normalize each archive before overlaying it. The caller commits the returned
 * directory only after writing its native handoff manifest.
 *
 * No ZIP entry is ever used as a filesystem path before validation. ZipFile
 * requires a complete central directory, unlike a local-header-only stream.
 * Spool only one compressed archive at a time and verify actual bytes and CRC
 * while streaming its files into the merged staging directory.
 */
public final class ModZipExtractor {
    private ModZipExtractor() {}

    @FunctionalInterface
    public interface InputOpener { InputStream open() throws IOException; }

    public static final class Archive {
        private final String name;
        private final InputOpener opener;
        public Archive(String name, InputOpener opener) {
            this.name = Objects.requireNonNull(name);
            this.opener = Objects.requireNonNull(opener);
        }
    }

    public static final class Limits {
        private final int entries, depth, segmentLength;
        private final long fileBytes, totalBytes, inputBytes;
        public Limits(int entries, int depth, int segmentLength,
                      long fileBytes, long totalBytes, long inputBytes) {
            if (entries < 1 || depth < 1 || segmentLength < 1 ||
                fileBytes < 1 || totalBytes < 1 || inputBytes < 1) {
                throw new IllegalArgumentException("Invalid ZIP staging limits");
            }
            this.entries = entries;
            this.depth = depth;
            this.segmentLength = segmentLength;
            this.fileBytes = fileBytes;
            this.totalBytes = totalBytes;
            this.inputBytes = inputBytes;
        }
    }

    private static final class Budget {
        int entries;
        long extracted, compressed;
    }

    private static final class Entry {
        final ZipEntry source;
        final String path;
        Entry(ZipEntry source, String path) { this.source = source; this.path = path; }
    }

    private static final String AUTHORED_ROOT =
        "(?i)ini|rules|art|ai|maps(?:md|mo\\d*)?|campaigns?|missions?(?:md|mo)?|resources|sound|taunts|theater|theatre";
    private static final int BUFFER_BYTES = 1024 * 1024;
    // ZipFile loads central-directory metadata before we can enumerate it.
    // Keep metadata bounded independently of the much larger game-data cap.
    private static final long MAX_CENTRAL_BYTES = 64L * 1024 * 1024;
    private static final LinkOption NO_LINKS = LinkOption.NOFOLLOW_LINKS;

    /**
     * archives is in caller-selected overlay order (base first, later patch
     * wins). workingDirectory must be a fresh, empty, caller-owned directory.
     * Its merged child is the only directory that may be committed.
     */
    public static File extract(File workingDirectory, List<Archive> archives, Limits limits) throws IOException {
        Path work = workingDirectory.toPath();
        if (!Files.isDirectory(work, NO_LINKS)) throw new IOException("Unsafe ZIP staging directory");
        try (DirectoryStream<Path> entries = Files.newDirectoryStream(work)) {
            if (entries.iterator().hasNext()) throw new IOException("ZIP staging directory is not empty");
        }
        if (archives.isEmpty()) throw new IOException("No ZIP archives selected");

        Path merged = Files.createDirectory(work.resolve("merged"));
        Budget budget = new Budget();
        Map<String, Path> mergedDirectories = new HashMap<>();
        Map<String, Path> mergedFiles = new HashMap<>();
        mergedDirectories.put("", merged);
        try {
            for (Archive archive : archives) {
                Path compressed = Files.createTempFile(work, "source-", ".zip");
                try {
                    spoolArchive(archive, compressed, limits, budget);
                    preflightCentralDirectory(compressed, limits.entries - budget.entries);
                    try (ZipFile zip = new ZipFile(compressed.toFile())) {
                        mergeArchive(zip, work, mergedDirectories, mergedFiles, limits, budget);
                    }
                } catch (IOException error) {
                    throw new IOException("Could not import ZIP \"" + archive.name + "\": " + error.getMessage(), error);
                } finally {
                    Files.deleteIfExists(compressed);
                }
            }
            return merged.toFile();
        } catch (IOException | RuntimeException error) {
            // Nothing has been exposed to the player/native mount. The caller
            // will also remove its private working directory on failure.
            try { deleteTree(merged); } catch (IOException cleanup) { error.addSuppressed(cleanup); }
            throw error;
        }
    }

    private static void spoolArchive(Archive archive, Path destination, Limits limits, Budget budget) throws IOException {
        try (InputStream source = archive.opener.open()) {
            if (source == null) throw new IOException("Archive could not be opened");
            try (OutputStream output = Files.newOutputStream(destination)) {
                byte[] buffer = new byte[BUFFER_BYTES];
                int count;
                while ((count = source.read(buffer)) != -1) {
                    if (count > limits.inputBytes - budget.compressed) throw new IOException("Selected ZIPs exceed the archive read limit");
                    budget.compressed += count;
                    output.write(buffer, 0, count);
                }
            }
        }
    }

    /** Read a little-endian unsigned ZIP field, bounded by Java's signed long. */
    private static long littleEndian(byte[] data, int offset, int bytes) throws IOException {
        long value = 0;
        for (int i = bytes - 1; i >= 0; i--) value = (value << 8) | (data[offset + i] & 0xffL);
        if (value < 0) throw new IOException("ZIP metadata exceeds safe integer range");
        return value;
    }

    private static byte[] readAt(RandomAccessFile file, long offset, int size) throws IOException {
        if (offset < 0 || offset > file.length() - size) throw new IOException("Invalid ZIP metadata offset");
        byte[] data = new byte[size];
        file.seek(offset);
        file.readFully(data);
        return data;
    }

    /** Bound the central directory before ZipFile allocates metadata. Normal
     * ZIP and ZIP64 are admitted; split archives are not. ZipFile still parses
     * the directory itself, and every extracted file is checked independently. */
    private static void preflightCentralDirectory(Path compressed, int remainingEntries) throws IOException {
        try (RandomAccessFile file = new RandomAccessFile(compressed.toFile(), "r")) {
            long length = file.length();
            int tailSize = (int)Math.min(length, 22L + 65535);
            byte[] tail = readAt(file, length - tailSize, tailSize);
            int end = -1;
            for (int i = tail.length - 22; i >= 0; i--) {
                if (littleEndian(tail, i, 4) == 0x06054b50L &&
                    i + 22 + littleEndian(tail, i + 20, 2) == tail.length) {
                    if (end >= 0) throw new IOException("Ambiguous ZIP central directory");
                    end = i;
                }
            }
            if (end < 0) throw new IOException("ZIP central directory is missing or truncated");
            long endOffset = length - tailSize + end;
            long disk = littleEndian(tail, end + 4, 2);
            long centralDisk = littleEndian(tail, end + 6, 2);
            long diskEntries = littleEndian(tail, end + 8, 2);
            long entries = littleEndian(tail, end + 10, 2);
            long centralBytes = littleEndian(tail, end + 12, 4);
            long centralOffset = littleEndian(tail, end + 16, 4);
            long centralBoundary = endOffset;

            byte[] locator = endOffset >= 20 ? readAt(file, endOffset - 20, 20) : new byte[20];
            if (littleEndian(locator, 0, 4) == 0x07064b50L) {
                if (littleEndian(locator, 4, 4) != 0 || littleEndian(locator, 16, 4) != 1) {
                    throw new IOException("Split ZIP archives are unsupported");
                }
                long zip64Offset = littleEndian(locator, 8, 8);
                byte[] record = readAt(file, zip64Offset, 56);
                long recordSize = littleEndian(record, 4, 8);
                if (littleEndian(record, 0, 4) != 0x06064b50L ||
                    recordSize < 44 || zip64Offset > endOffset - 20 - 12 ||
                    recordSize != endOffset - 20 - 12 - zip64Offset) {
                    throw new IOException("Invalid ZIP64 end record");
                }
                disk = littleEndian(record, 16, 4);
                centralDisk = littleEndian(record, 20, 4);
                diskEntries = littleEndian(record, 24, 8);
                entries = littleEndian(record, 32, 8);
                centralBytes = littleEndian(record, 40, 8);
                centralOffset = littleEndian(record, 48, 8);
                centralBoundary = zip64Offset;
            } else if (centralBytes == 0xffffffffL || centralOffset == 0xffffffffL) {
                throw new IOException("Missing ZIP64 end record");
            }
            if (disk != 0 || centralDisk != 0 || diskEntries != entries) {
                throw new IOException("Split ZIP archives are unsupported");
            }
            if (entries > remainingEntries) throw new IOException("Selected ZIPs contain too many entries");
            if (centralBytes > MAX_CENTRAL_BYTES) throw new IOException("ZIP central-directory metadata exceeds its safe limit");
            if (centralBytes < 46 * entries || centralOffset > centralBoundary ||
                centralBytes > centralBoundary - centralOffset) throw new IOException("Invalid ZIP central directory bounds");
        }
    }

    private static String key(String path) { return path.toLowerCase(Locale.ROOT); }

    private static String normalize(String raw, Limits limits) throws IOException {
        String replaced = raw.replace('\\', '/');
        if (replaced.startsWith("/")) throw new IOException("Unsafe ZIP path: " + raw);
        List<String> parts = new ArrayList<>();
        for (String part : replaced.split("/", -1)) {
            if (part.isEmpty() || part.equals(".")) continue;
            if (part.equals("..") || part.indexOf('\0') >= 0 || part.indexOf(':') >= 0 ||
                part.length() > limits.segmentLength) throw new IOException("Unsafe ZIP path: " + raw);
            parts.add(part);
            if (parts.size() > limits.depth) throw new IOException("ZIP path is too deeply nested: " + raw);
        }
        return String.join("/", parts);
    }

    /** Same policy as redalert2/src/content/ArchiveLayout.ts: strip at most
     * one common distribution directory, not a real game directory. Explicit
     * empty/sibling directory entries participate in the wrapper decision. */
    private static String commonRoot(List<Entry> files, Collection<String> directories) {
        if (files.isEmpty()) return "";
        int slash = files.get(0).path.indexOf('/');
        if (slash < 0) return "";
        String root = key(files.get(0).path.substring(0, slash));
        if (root.matches(AUTHORED_ROOT)) return "";
        for (Entry file : files) {
            int separator = file.path.indexOf('/');
            if (separator < 0 || !key(file.path.substring(0, separator)).equals(root)) return "";
        }
        for (String directory : directories) {
            String first = directory.split("/", 2)[0];
            if (!key(first).equals(root)) return "";
        }
        return root;
    }

    private static String stripRoot(String path, String root) {
        if (root.isEmpty()) return path;
        int slash = path.indexOf('/');
        return slash < 0 ? "" : path.substring(slash + 1);
    }

    private static void addDirectory(String path, Map<String, String> directories, Set<String> files) throws IOException {
        // Register every ancestor before files can be written. Explicit
        // directory records and case-only aliases are ordinary Windows paths.
        String parent = "";
        for (String part : path.split("/")) {
            parent = parent.isEmpty() ? part : parent + "/" + part;
            String folded = key(parent);
            if (files.contains(folded)) throw new IOException("ZIP file/directory collision: " + parent);
            directories.putIfAbsent(folded, parent);
        }
    }

    private static void mergeArchive(ZipFile zip, Path work,
                                     Map<String, Path> mergedDirectories, Map<String, Path> mergedFiles,
                                     Limits limits, Budget budget) throws IOException {
        List<Entry> files = new ArrayList<>();
        Set<String> localFileKeys = new HashSet<>();
        Map<String, String> localDirectories = new LinkedHashMap<>();
        long declaredBytes = 0;
        Enumeration<? extends ZipEntry> entries = zip.entries();
        while (entries.hasMoreElements()) {
            ZipEntry entry = entries.nextElement();
            if (++budget.entries > limits.entries) throw new IOException("Selected ZIPs contain too many entries");
            String path = normalize(entry.getName(), limits);
            boolean directory = entry.isDirectory() || entry.getName().endsWith("\\");
            if (directory) {
                if (entry.getSize() != 0 || entry.getCrc() != 0) throw new IOException("Invalid directory ZIP entry: " + path);
                // A harmless "." directory marker is merely the archive root.
                if (!path.isEmpty()) addDirectory(path, localDirectories, localFileKeys);
                continue;
            }
            if (path.isEmpty()) throw new IOException("ZIP contains an empty file path");
            int slash = path.lastIndexOf('/');
            if (slash >= 0) addDirectory(path.substring(0, slash), localDirectories, localFileKeys);
            String folded = key(path);
            if (localDirectories.containsKey(folded)) throw new IOException("ZIP file/directory collision: " + path);
            if (!localFileKeys.add(folded)) throw new IOException("Duplicate case-insensitive ZIP path: " + path);
            long size = entry.getSize();
            if (size < 0 || size > limits.fileBytes || entry.getCrc() < 0) throw new IOException("Invalid or oversized ZIP entry: " + path);
            if (size > limits.totalBytes - budget.extracted - declaredBytes) throw new IOException("Selected ZIPs exceed the safe extraction limit");
            declaredBytes += size;
            files.add(new Entry(entry, path));
        }
        if (files.isEmpty()) throw new IOException("ZIP contains no usable files");

        String root = commonRoot(files, localDirectories.values());
        // Normalize *this* archive before seeing the next one. Canonical
        // existing directory spellings avoid two Unix directories that the
        // shared Windows-style game lookup would treat as the same directory.
        for (String directory : localDirectories.values()) {
            String normalized = stripRoot(directory, root);
            if (!normalized.isEmpty()) {
                checkReservedPath(normalized);
                resolveDirectory(normalized, mergedDirectories, mergedFiles);
            }
        }
        byte[] buffer = new byte[BUFFER_BYTES];
        for (Entry entry : files) {
            String normalized = stripRoot(entry.path, root);
            checkReservedPath(normalized);
            String folded = key(normalized);
            if (mergedDirectories.containsKey(folded)) throw new IOException("ZIP overlay file/directory collision: " + normalized);
            int slash = normalized.lastIndexOf('/');
            Path parent = resolveDirectory(slash < 0 ? "" : normalized.substring(0, slash), mergedDirectories, mergedFiles);
            Path existing = mergedFiles.get(folded);
            Path target = existing != null ? existing : parent.resolve(normalized.substring(slash + 1));
            if (existing != null) {
                if (!Files.isRegularFile(target, NO_LINKS)) throw new IOException("Unsafe ZIP overlay target: " + normalized);
            } else if (Files.exists(target, NO_LINKS)) {
                throw new IOException("Unexpected ZIP staging file: " + normalized);
            }
            Path partial = Files.createTempFile(work, "entry-", ".part");
            try {
                extractEntry(zip, entry.source, partial, limits, budget, buffer);
                if (existing != null) Files.move(partial, target, StandardCopyOption.REPLACE_EXISTING);
                else Files.move(partial, target);
                mergedFiles.put(folded, target);
            } finally {
                Files.deleteIfExists(partial);
            }
        }
    }

    private static void checkReservedPath(String path) throws IOException {
        if (path.isEmpty() || key(path.split("/", 2)[0]).equals("manifest.json")) {
            throw new IOException("ZIP uses a reserved or empty game-import path: " + path);
        }
    }

    private static Path resolveDirectory(String path, Map<String, Path> directories, Map<String, Path> files) throws IOException {
        Path actual = directories.get("");
        if (path.isEmpty()) return actual;
        String logical = "";
        for (String part : path.split("/")) {
            logical = logical.isEmpty() ? part : logical + "/" + part;
            String folded = key(logical);
            if (files.containsKey(folded)) throw new IOException("ZIP overlay file/directory collision: " + logical);
            Path present = directories.get(folded);
            if (present != null) {
                if (!Files.isDirectory(present, NO_LINKS)) throw new IOException("Unsafe ZIP overlay directory: " + logical);
                actual = present;
            } else {
                actual = Files.createDirectory(actual.resolve(part));
                directories.put(folded, actual);
            }
        }
        return actual;
    }

    private static void extractEntry(ZipFile zip, ZipEntry entry, Path partial, Limits limits, Budget budget, byte[] buffer) throws IOException {
        CRC32 crc = new CRC32();
        long received = 0;
        try (InputStream source = zip.getInputStream(entry); OutputStream output = Files.newOutputStream(partial)) {
            int count;
            while ((count = source.read(buffer)) != -1) {
                if (count > limits.fileBytes - received || count > entry.getSize() - received ||
                    count > limits.totalBytes - budget.extracted) throw new IOException("ZIP entry exceeds its safe length: " + entry.getName());
                output.write(buffer, 0, count);
                crc.update(buffer, 0, count);
                received += count;
                budget.extracted += count;
            }
        }
        if (received != entry.getSize() || crc.getValue() != entry.getCrc()) {
            throw new IOException("ZIP entry length or checksum is invalid: " + entry.getName());
        }
    }

    private static void deleteTree(Path path) throws IOException {
        Files.walkFileTree(path, new SimpleFileVisitor<Path>() {
            @Override public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                Files.delete(file);
                return FileVisitResult.CONTINUE;
            }
            @Override public FileVisitResult postVisitDirectory(Path dir, IOException failure) throws IOException {
                if (failure != null) throw failure;
                Files.delete(dir);
                return FileVisitResult.CONTINUE;
            }
        });
    }
}
