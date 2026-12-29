package io.stillm8.rtsengine;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;

/** JDK-only qualification of the exact extractor invoked by MainActivity. */
public final class ModZipExtractorTest {
    private static final ModZipExtractor.Limits NORMAL =
        new ModZipExtractor.Limits(200, 12, 120, 1024 * 1024, 4L * 1024 * 1024, 4L * 1024 * 1024);
    private static int passed;

    private static byte[] utf8(String text) { return text.getBytes(StandardCharsets.UTF_8); }

    private static byte[] zip(String... namesAndContents) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream out = new ZipOutputStream(bytes)) {
            for (int i = 0; i < namesAndContents.length; i += 2) {
                String name = namesAndContents[i];
                out.putNextEntry(new ZipEntry(name));
                if (!name.endsWith("/") && !name.endsWith("\\")) out.write(utf8(namesAndContents[i+1]));
                out.closeEntry();
            }
        }
        return bytes.toByteArray();
    }

    private static ModZipExtractor.Archive archive(String name, byte[] bytes) {
        return new ModZipExtractor.Archive(name, () -> new ByteArrayInputStream(bytes));
    }

    private static void equal(Object actual, Object expected) {
        if (!Objects.equals(actual, expected)) throw new AssertionError("Expected " + expected + "; got " + actual);
    }

    private static void present(Path path) {
        if (!Files.exists(path, LinkOption.NOFOLLOW_LINKS)) throw new AssertionError("Missing " + path);
    }

    private static void absent(Path path) {
        if (Files.exists(path, LinkOption.NOFOLLOW_LINKS)) throw new AssertionError("Unexpected " + path);
    }

    private static void text(Path root, String path, String expected) throws IOException {
        equal(Files.readString(root.resolve(path)), expected);
    }

    private static void clean(Path path) throws IOException {
        try (var files = Files.walk(path)) {
            for (Path file : files.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(file);
        }
    }

    @FunctionalInterface private interface Check { void check(Path root) throws Exception; }

    private static void valid(String name, List<ModZipExtractor.Archive> archives, Check check) throws Exception {
        Path work = Files.createTempDirectory("ra2-native-zip-test-");
        try {
            Path root = ModZipExtractor.extract(work.toFile(), archives, NORMAL).toPath();
            check.check(root);
            try (var entries = Files.list(work)) { equal(entries.map(p -> p.getFileName().toString()).toList(), List.of("merged")); }
            passed++;
            System.out.println("PASS " + name);
        } finally { clean(work); }
    }

    private static void invalid(String name, ModZipExtractor.Limits limits,
                                List<ModZipExtractor.Archive> archives, String message) throws Exception {
        Path work = Files.createTempDirectory("ra2-native-zip-test-");
        try {
            try {
                ModZipExtractor.extract(work.toFile(), archives, limits);
                throw new AssertionError("Expected rejection: " + name);
            } catch (IOException error) {
                if (message != null && !error.getMessage().contains(message)) throw new AssertionError(error);
            }
            try (var entries = Files.list(work)) { equal(entries.count(), 0L); }
            passed++;
            System.out.println("PASS rejected and cleaned " + name);
        } finally { clean(work); }
    }

    private static List<ModZipExtractor.Archive> one(String... contents) throws IOException {
        return List.of(archive("selected.zip", zip(contents)));
    }

    private static byte[] corruptedStoredZip() throws IOException {
        byte[] payload = utf8("qa-unique-stored-payload");
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        CRC32 crc = new CRC32(); crc.update(payload);
        try (ZipOutputStream out = new ZipOutputStream(bytes)) {
            ZipEntry entry = new ZipEntry("rules.ini");
            entry.setMethod(ZipEntry.STORED);
            entry.setSize(payload.length);
            entry.setCompressedSize(payload.length);
            entry.setCrc(crc.getValue());
            out.putNextEntry(entry); out.write(payload); out.closeEntry();
        }
        byte[] data = bytes.toByteArray();
        int offset = -1;
        for (int i = 0; i <= data.length - payload.length; i++) {
            if (Arrays.equals(Arrays.copyOfRange(data, i, i + payload.length), payload)) { offset = i; break; }
        }
        if (offset < 0) throw new AssertionError("Stored fixture not found");
        data[offset] ^= 1;
        return data;
    }

    private static byte[] zip64(byte[] plain) {
        // Force ZIP64 central directory metadata on a tiny authored archive.
        int end = plain.length - 22;
        ByteBuffer old = ByteBuffer.wrap(plain).order(ByteOrder.LITTLE_ENDIAN);
        long centralBytes = Integer.toUnsignedLong(old.getInt(end + 12));
        long centralOffset = Integer.toUnsignedLong(old.getInt(end + 16));
        int entries = Short.toUnsignedInt(old.getShort(end + 10));
        ByteBuffer result = ByteBuffer.allocate(plain.length + 56 + 20).order(ByteOrder.LITTLE_ENDIAN);
        result.put(plain,0,end);
        result.putInt(0x06064b50).putLong(44).putShort((short)45).putShort((short)45)
            .putInt(0).putInt(0).putLong(entries).putLong(entries).putLong(centralBytes).putLong(centralOffset);
        result.putInt(0x07064b50).putInt(0).putLong(end).putInt(1);
        result.putInt(0x06054b50).putShort((short)0).putShort((short)0)
            .putShort((short)0xffff).putShort((short)0xffff).putInt(-1).putInt(-1).putShort((short)0);
        return result.array();
    }

    public static void main(String[] args) throws Exception {
        var base = archive("01-base.zip", zip("Base/", "", "Base/MODCD.INI", "base manifest",
            "Base/RULESMD.INI", "base rules", "Base/Data/Shared.bin", "base bytes",
            "Base/Data/Keep.bin", "keep bytes"));
        var patch = archive("02-patch.zip", zip("Patch/", "", "Patch/rulesmd.ini", "patch rules",
            "Patch/data/shared.bin", "patch bytes", "Patch/data/Added.bin", "new bytes"));
        valid("independently wrapped base + patch, ordered overwrite and canonical directories", List.of(base, patch), root -> {
            text(root, "MODCD.INI", "base manifest"); text(root, "RULESMD.INI", "patch rules");
            text(root, "Data/Shared.bin", "patch bytes"); text(root, "Data/Keep.bin", "keep bytes");
            text(root, "Data/Added.bin", "new bytes");
            absent(root.resolve("Base")); absent(root.resolve("Patch")); absent(root.resolve("data"));
        });
        valid("given overlay order is authoritative", List.of(patch, base), root -> {
            text(root, "rulesmd.ini", "base rules"); text(root, "data/shared.bin", "base bytes");
        });
        valid("one wrapper only; inner unknown authored folder preserved", one("Release/Data/Marker.txt", "payload"),
            root -> {text(root, "Data/Marker.txt", "payload"); absent(root.resolve("Marker.txt"));});
        valid("actual MapsMO root preserved on overlay", List.of(base, archive("maps.zip", zip("MapsMO/Standard/Arena.map", "authored"))),
            root -> text(root, "MapsMO/Standard/Arena.map", "authored"));
        valid("rooted base plus wrapped patch", List.of(archive("base.zip", zip("rules.ini", "base", "Keep.txt", "keep")),
            archive("patch.zip", zip("Release/RULES.INI", "patch"))),
            root -> {text(root, "rules.ini", "patch");text(root,"Keep.txt","keep");});
        valid("mixed roots within one archive are not flattened or merged", one("Base/a.txt","a","Patch/a.txt","b"),
            root -> {text(root,"Base/a.txt","a");text(root,"Patch/a.txt","b");});
        valid("explicit sibling directory obstructs wrapper stripping", one("Release/rules.ini","rules","Other/",""),
            root -> {text(root,"Release/rules.ini","rules");absent(root.resolve("rules.ini"));});
        valid("harmless dot root marker and zero-byte entry", one("./","","./Release/RULES.INI","rules","./Release/empty.dat",""),
            root -> {text(root,"RULES.INI","rules");text(root,"empty.dat","");});

        valid("ZIP64 central metadata for actual tiny content",List.of(archive("zip64.zip",zip64(zip("Release/rules.ini","zip64")))),
            root -> text(root,"rules.ini","zip64"));
        byte[] spoofedCount=zip("rules.ini","content");
        ByteBuffer.wrap(spoofedCount).order(ByteOrder.LITTLE_ENDIAN).putShort(spoofedCount.length-14,(short)500)
            .putShort(spoofedCount.length-12,(short)500);
        invalid("declared central count before allocation",NORMAL,List.of(archive("count.zip",spoofedCount)),"too many entries");
        byte[] spoofedCentral=zip("rules.ini","content");
        ByteBuffer.wrap(spoofedCentral).order(ByteOrder.LITTLE_ENDIAN).putInt(spoofedCentral.length-10,65*1024*1024);
        invalid("central metadata cap before allocation",NORMAL,List.of(archive("central.zip",spoofedCentral)),"central-directory metadata");
        invalid("valid base plus non-ZIP patch",NORMAL,List.of(base,archive("bad.zip",utf8("not zip"))),"bad.zip");
        invalid("valid base plus empty archive",NORMAL,List.of(base,archive("empty.zip",zip())),"no usable files");
        invalid("valid base plus directory-only archive",NORMAL,List.of(base,archive("dirs.zip",zip("Only/",""))),"no usable files");
        byte[] truncated=zip("rules.ini","content");
        invalid("truncated central directory",NORMAL,List.of(base,archive("truncated.zip",Arrays.copyOf(truncated,truncated.length-10))),"truncated.zip");
        invalid("corrupt stored entry CRC",NORMAL,List.of(base,archive("crc.zip",corruptedStoredZip())),"checksum");
        invalid("case-insensitive duplicate file in one archive",NORMAL,one("Data/A.txt","a","data/a.TXT","b"),"Duplicate");
        invalid("file then directory collision in one archive",NORMAL,one("root","a","ROOT/child","b"),"collision");
        invalid("directory then file collision in one archive",NORMAL,one("root/child","a","ROOT","b"),"collision");
        invalid("file directory collision across archives",NORMAL,List.of(archive("base.zip",zip("DATA","file")),
            archive("patch.zip",zip("DATA/child","nested","rules.ini","rules"))),"overlay file/directory collision");
        invalid("directory file collision across archives",NORMAL,List.of(archive("base.zip",zip("Data/child","nested","rules.ini","rules")),
            archive("patch.zip",zip("DATA","file"))),"overlay file/directory collision");
        invalid("reserved native manifest inside wrapper",NORMAL,one("Release/manifest.json","{}","Release/rules.ini","rules"),"reserved");
        invalid("absolute path",NORMAL,one("/escaped.txt","bad"),"Unsafe");
        invalid("Windows drive path",NORMAL,one("C:/escaped.txt","bad"),"Unsafe");
        invalid("traversal using backslashes",NORMAL,one("Release\\..\\escaped.txt","bad"),"Unsafe");
        invalid("traversal directory entry",NORMAL,one("Release/rules.ini","ok","../escaped/",""),"Unsafe");
        invalid("too-deep path before root stripping",new ModZipExtractor.Limits(200,2,120,1024,1024,65536),one("A/B/C/rules.ini","x"),"deeply nested");
        invalid("oversized path segment",new ModZipExtractor.Limits(200,12,6,1024,1024,65536),one("toolong.txt","x"),"Unsafe");
        invalid("entry cap across base and patch",new ModZipExtractor.Limits(2,12,120,1024,1024,65536),
            List.of(archive("base.zip",zip("a","a","b","b")),archive("patch.zip",zip("c","c"))),"too many entries");
        invalid("per-file byte cap",new ModZipExtractor.Limits(200,12,120,3,1024,65536),one("rules.ini","1234"),"oversized");
        invalid("aggregate extraction counts overwritten bytes",new ModZipExtractor.Limits(200,12,120,10,5,65536),
            List.of(archive("a.zip",zip("rules.ini","123")),archive("b.zip",zip("rules.ini","456"))),"extraction limit");
        invalid("compressed input cap",new ModZipExtractor.Limits(200,12,120,1024,1024,20),one("rules.ini","x"),"archive read limit");

        Path work=Files.createTempDirectory("ra2-native-zip-link-");
        try{
            Path outside=Files.createDirectory(work.resolve("outside"));
            Path link=Files.createSymbolicLink(work.resolve("link"),outside);
            try { ModZipExtractor.extract(link.toFile(),one("rules.ini","x"),NORMAL); throw new AssertionError("symlink accepted"); }
            catch(IOException expected){equal(expected.getMessage(),"Unsafe ZIP staging directory");}
            absent(outside.resolve("merged"));passed++;System.out.println("PASS rejected symlink staging root");
        }finally{clean(work);}
        System.out.println("PASS " + passed + " actual native ZIP extraction/overlay/cap/security/cleanup cases");
    }
}
