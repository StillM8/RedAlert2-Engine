# Product Identity, Branding & Version Metadata Audit

**Project:** `/mnt/ssd256/projects/RedAlert2-Engine`
**Target brand:** **Open RTS Engine**
**Target identifiers:** `io.stillm8.rtsengine`
**Audit scope:** web/engine, Tauri desktop, Android, iOS, CI/release
**Method:** read-only static analysis of every shipped source, manifest, resource and workflow file.

---

## 0. How to read this report

Every finding is classified into exactly one of two buckets:

| Bucket | Meaning | Action |
| --- | --- | --- |
| **Product identity** | The application's *own* name, title, icon, package id, binary name, artifact filename, or version. The user reads this as "what this app is called". | **Rename to Open RTS Engine.** |
| **Compatibility target** | A reference to the *user's own* Red Alert 2 / Yuri's Revenge installation, mod names, content origins, in-game faction names, or third-party project credits. | **Do not rename.** See [§9](#9-do-not-rename--compatibility-target-references-that-must-stay). |

### Snapshot note (important)

**Another agent was implementing branding changes concurrently while this audit ran.**
The **"Current value"** column quotes the **committed `HEAD` state** (`git show HEAD:<path>`)
so that line references stay stable and the table remains a complete baseline inventory.
The **"Proposed value"** column is what the value *should become*; where a concurrent
edit already applied it, that is noted inline as **"✅ applied"**.

As of the end of the audit, the following had **already been applied in the working
tree** by the concurrent implementation effort:

| Already applied | File |
| --- | --- |
| `productName`, window `title`, `shortDescription`, `longDescription` → Open RTS Engine | `redalert2/src-tauri/tauri.conf.json` |
| `app_name` → `Open RTS Engine` | `android/app/src/main/res/values/strings.xml` |
| `version` → `0.1.0-beta.1` | `redalert2/src/version.ts` |
| Neutral brand mark (concentric command-range rings + chevron, teal on dark) replacing all C&C / Yuri artwork | `redalert2/src-tauri/icons/*` (17 files), `android/.../drawable/app_icon.png`, `android/.../drawable/app_icon_ra2.png`, `ios/.../AppIcon.appiconset/AppIcon.png` |
| Neutral loading screens replacing the retail artwork | `redalert2/public/res/img/ra2-loading.png`, `yr-loading.png` |
| New generator script for the above | `scripts/generate-brand-assets.py` (new), plus `icons/256x256.png`, `icons/512x512.png` (new) |
| Retail CSF string tables stripped from build output | `redalert2/vite.config.ts` (new `strip-retail-string-tables` plugin) |
| iOS build no longer hard-fails on missing CSF files | `scripts/build-ios.sh` (fail → warn) |

**Still open after that work** (confirmed by re-grepping the working tree): every
release-pipeline filename, the web `<title>`/meta tags, `MenuVideo.tsx`,
`GameResourcesViewer.tsx`, `CreditsScreen.ts`, the Android and iOS fatal-recovery
notices, the Android `User-Agent`, the Rust crate/binary name, the iOS Xcode project
name, all five version-string locations except `version.ts`, and — importantly —
**`redalert2/public/res/menulogo.png`, the in-app "RED ALERT 2" wordmark, which the
concurrent icon work did not touch.**

### Headline findings

1. **The release pipeline is the single largest leak.** Every published artifact is
   named `Red-Alert-2-<version>-…`, the GitHub Release title is
   `"Red Alert 2 $VERSION"`, and the workflow itself is named
   `Build Red Alert 2 all platforms`. This is what a user sees in their downloads
   folder and in the release feed — it is the identity, not a subtitle.
2. **Android still ships "Red Alert 2" as the launcher label.** `app_name` is the
   string under the app's icon on the home screen.
3. **The Tauri desktop window title and product name still say "Red Alert 2"** at HEAD.
4. **The web app's `<title>`, meta keywords and meta description still market
   themselves as "Red Alert 2 Web".**
5. **The application icon in every shipped shell is the C&C franchise logo**
   (Allied eagle + Soviet hammer-and-sickle, and a Yuri "psychic dominator" crest on
   iOS). This is a *trademark* problem, not merely a naming problem, and it is the
   highest-risk item in the report. *(A concurrent implementation pass has since
   replaced these with a neutral geometric mark — see the snapshot note. The in-app
   `menulogo.png` wordmark was still outstanding.)*
6. **There are five independent version strings**, three of which already disagree
   with each other (`0.0.1`, `0.1.0`, `0.1.0-beta.1`). See [§8](#8-version-single-source-of-truth).
7. **Nothing has been publicly published.** `gh api repos/StillM8/RedAlert2-Engine/releases`
   returns `[]`, and `gh release view engine-v0.1.0-beta.1` returns `release not found`.
   **This is the decisive fact for identifier changes** — see [§7](#7-binary-artifact-naming-and-upgrade-safety).

---

## 1. Master finding table

### 1.1 Web / engine (TypeScript + Vite)

| # | Bucket | File:line | Current value | Proposed value | Notes |
| --- | --- | --- | --- | --- | --- |
| W1 | Product identity | `redalert2/index.html:5` | `<title>Red Alert 2 Web</title>` | `<title>Open RTS Engine</title>` | Browser tab / window title, history entry, PWA title. Primary web identity. |
| W2 | Product identity | `redalert2/index.html:6-7` | `content="Red Alert 2, RA2, webra2, Red Alert 2 in browser, play Red Alert online, web RTS, real-time strategy, online game, RA2WEB"` | `content="Open RTS Engine, open rts, real-time strategy, online game, RTS"` | SEO keywords still advertise the old brand and the old `ra2web` host. |
| W3 | Product identity | `redalert2/index.html:8` | `<meta name="description" content="Play the classic Red Alert 2 experience right in your browser — no download or install required. …">` | `<meta name="description" content="Open RTS Engine is a cross-platform real-time strategy engine for your own Red Alert 2, Yuri's Revenge and compatible mod content. …">` | Market copy. The trailing "Red Alert 2" is a *compatibility target*, but the lead-in markets the app under the old brand. Rewrite so the app is named first. |
| W4 | Product identity | `redalert2/index.html:9` | `<link rel="icon" type="image/svg+xml" href="/vite.svg" />` | `<link rel="icon" type="image/svg+xml" href="/icon.svg" />` + ship the file | **Broken reference.** `redalert2/public/vite.svg` does not exist → 404 in every build. Also still the default Vite scaffold favicon. Ship a real neutral favicon. |
| W5 | Product identity | `redalert2/src/gui/component/MenuVideo.tsx:54` | `RED ALERT 2 WEB` | `OPEN RTS ENGINE` | Fallback text rendered in the main-menu video frame when no video is available. Directly user-visible. |
| W6 | Product identity | `redalert2/src/gui/component/GameResourcesViewer.tsx:68` | `<h1>RA2 Web - Game Resource Storage Browser</h1>` | `<h1>Open RTS Engine - Game Resource Storage Browser</h1>` | Page heading in the in-app storage browser. |
| W7 | Product identity | `redalert2/src/gui/screen/mainMenu/credits/CreditsScreen.ts:95` | `` `RA2 Web Team\t\n\n` `` | `` `Open RTS Engine Team\t\n\n` `` | Fallback credits content. This is the project's *own* team name, not a third-party credit. |
| W8 | Product identity | `redalert2/src/gui/screen/mainMenu/credits/CreditsScreen.ts:97` | `` `React Migration\tRA2 Web Team\n` `` | `` `React Migration\tOpen RTS Engine Team\n` `` | Same. |
| W9 | Product identity | `redalert2/src/gui/screen/mainMenu/credits/CreditsScreen.ts:96` | `` `Original Project Development\tChronodivide\n` `` | *keep, optionally annotate* | **Borderline.** This credits the upstream project by name — a legitimate provenance credit. But shipping it in the fallback credits without the neutral brand above it reads as if the app *is* Chrono Divide. Recommend keeping the name but adding a clear "upstream / original project" qualifier so the credit is not mistaken for the app's own identity. |
| W10 | Product identity | `redalert2/src/gui/screen/mainMenu/mapSel/MapSelScreen.ts:263` | `description: "RA2 Map"` | `description: "Red Alert 2 Map"` | File-picker filter description for custom map import. "RA2" is the *format's* origin — here it describes the file the user picks. **Borderline:** rename to the full "Red Alert 2 Map" for clarity, but do **not** change to "Open RTS Engine Map" (the file is a RA2 map, not an Open RTS Engine map). |
| W11 | Compatibility target | `redalert2/src/engine/GameProfile.ts:103` | `displayName: "Red Alert 2",` | *keep* | Profile id `ra2` display name in the Mods menu. Names the user's imported **game**, not the app. |
| W12 | Compatibility target | `redalert2/src/engine/GameProfile.ts:111` | `displayName: "Yuri's Revenge",` | *keep* | Same — the imported game profile. |
| W13 | Compatibility target | `redalert2/src/engine/gameRes/GameRes.ts:663` | `` `Required ${… ? "Red Alert 2 + Yuri's Revenge" : "Red Alert 2"} ` `` | *keep* | Error text naming the **required game archives** (`ra2.mix` etc.) the user must supply. |
| W14 | Compatibility target | `redalert2/src/shell/iosSeed.ts:482` | `title: "Select your Red Alert 2 / Yuri's Revenge folder",` | *keep* | Native folder-picker title. Points at the user's own game installation. |
| W15 | Compatibility target | `redalert2/public/res/locale/en-US.json:13` | `"ts:gameres_import_desc": "Choose your RA2/YR game folder below. …"` | *keep* | Import-flow copy naming the user's game folder. |
| W16 | Compatibility target | `redalert2/public/res/locale/en-US.json:370` | `"ts:gameres_download_desc": "Point the importer at a Red Alert 2 installation folder or a game-files archive stored on your device."` | *keep* | Same. |
| W17 | Compatibility target | `redalert2/public/res/locale/en-US.json:316` | `"ts:mapunsupportedgame": "The selected map doesn't appear to be a Red Alert 2 map."` | *keep* | Describes the *map file's* origin. |
| W18 | Compatibility target | `redalert2/public/res/locale/en-US.json:279` | `"gui:importmodunsupportedwarn": "The mod you are trying to install was not updated for the Chrono Divide game engine. You may still install any vanilla RA2 mod, …"` | *keep* (optional brand tweak) | Refers to the **Chrono Divide engine** the mod targets. That is a compatibility fact. The optional tweak is to say "the Open RTS Engine / Chrono Divide-compatible engine" so the user is not told the app *is* Chrono Divide. |
| W19 | Compatibility target | `redalert2/public/res/locale/zh-CN.json:13` | `"ts:gameres_import_desc": "请在下方选择 RA2/YR 游戏文件夹。…"` | *keep* | Same as W15. |
| W20 | Compatibility target | `redalert2/public/res/locale/zh-CN.json:281` | `"ts:mapunsupportedgame": "所选地图似乎不是红色井界地图。"` | *keep* | "红色井界" is the Chinese rendering of "Red Alert 2" as a **map origin**. Same as W17. |
| W21 | Compatibility target | `redalert2/public/res/locale/zh-CN.json:247` | `"gui:importmodunsupportedwarn": "您要安装的MOD未针对Chrono Divide游戏引擎进行更新。…"` | *keep* | Same as W18. |
| W22 | Compatibility target | `redalert2/public/res/locale/en-US.json:4` | `"gui:wwbrand": "WESTWOOD STUDIOS™ IS AN ELECTRONIC ARTS™ BRAND"` | *keep* | In-game UI string sourced from the retail CSF; a trademark disclaimer about the *original game's* brand, not this app's. |
| W23 | Compatibility target | `redalert2/public/res/locale/en-US.json:3` | `"txt_copyright": "© 2000 ELECTRONIC ARTS INC. ALL RIGHTS RESERVED"` | *keep* | Retail CSF copyright string for game content. |
| W24 | Compatibility target | `redalert2/public/mods.ini:28` | `Name=RA2 Vanilla Factions Patch` | *keep* | A real third-party mod's published name. |
| W25 | Compatibility target | `redalert2/public/mods.ini:19` | `Description=A mature overhaul of RA2, …` | *keep* | Third-party mod description text. |
| W26 | Compatibility target | `redalert2/public/config.ini:4-6` | `# … Keep the web` / `# default on the original Red Alert 2 ruleset.` / `engine = ra2` | *keep* | The comment describes the **content profile** the engine boots into. The `engine = ra2` value is load-bearing (it selects the retail ruleset) — do not touch. |
| W27 | Compatibility target | `redalert2/public/res/creditscd.txt:3` | `"Chrono Divide" is a fan-made recreation of the original "Command & Conquer: Red Alert 2"` | *keep* | Third-party project attribution + original game title. |
| W28 | Compatibility target | `redalert2/public/res/creditscd.txt:49` | `DeeZire's Red Alert 2 and Yuris Revenge INI Editing Guide` | *keep* | Cites a third-party document by name. |
| W29 | Compatibility target | `redalert2/public/res/creditscd.txt:62` | `"Red Alert 2" original credits follow:` | *keep* | Transitions into the *original game's* credits. |
| W30 | Compatibility target | `redalert2/public/res/artcd.ini` (whole file) | *(no "Red Alert 2" literal; only `RA2` in comments at lines 68, 89)* | *keep* | Contains only INI overrides for retail art. Comments reference the retail game's assets. |
| W31 | Compatibility target | `redalert2/public/servers.ini` (whole file) | *(no brand literal)* | *keep* | Server endpoints only; already blanked for offline play. |
| W32 | Product identity | `redalert2/src/game/ai/thirdpartbot/example/bot.ts:314` | `author: "RedAlert2 Web",` | `author: "Open RTS Engine",` | Metadata of the example bot shipped with the engine. Identifies *this project* as the author. |
| W33 | Product identity | `redalert2/src/network/lan/LanQrPayload.ts:124` | `throw new Error('This is not a redalert2 LAN multiplayer QR code.');` | `throw new Error('This is not an Open RTS Engine LAN multiplayer QR code.');` | Developer-facing error text; still uses the old brand. |
| W34 | Product identity | `redalert2/src/engine/Engine.ts:50`, `redalert2/src/engine/EngineType.ts:5` | `RedAlert2 = 3,` | *keep the enum member* | Internal TypeScript enum naming the **content engine variant**. Not user-visible; renaming it would be a large, risky refactor with zero user benefit. Explicitly out of scope. |
| W35 | Product identity | `redalert2/package.json:2` | `"name": "redalert2-web",` | `"name": "open-rts-engine-web",` | npm package name. `private: true`, so it never ships to a registry, but it appears in `bun.lock` and build logs. Low risk, low value. |
| W36 | Product identity | `redalert2/index.html:16` | `<div id="ra2web-root"></div>` | *keep* | DOM id. Internal contract between `index.html`, `Application.ts:513-516` and `App.tsx:42-44`. Changing it requires a coordinated multi-file edit for no user-visible gain. Document as a known legacy identifier. |

### 1.2 Tauri desktop shell

| # | Bucket | File:line | Current value | Proposed value | Notes |
| --- | --- | --- | --- | --- | --- |
| T1 | Product identity | `redalert2/src-tauri/tauri.conf.json:3` | `"productName": "Red Alert 2",` | `"productName": "Open RTS Engine",` | **Sets the OS-visible application name** in the taskbar, Start menu, and `.desktop` file. ✅ applied in working tree. |
| T2 | Product identity | `redalert2/src-tauri/tauri.conf.json:15` | `"title": "Red Alert 2",` | `"title": "Open RTS Engine",` | **Window title bar.** ✅ applied in working tree. |
| T3 | Product identity | `redalert2/src-tauri/tauri.conf.json:33` | `"shortDescription": "A cross-platform Red Alert 2 and Yuri's Revenge engine"` | `"shortDescription": "A cross-platform engine for user-provided Red Alert 2 and Yuri's Revenge content"` | Tauri bundle short description (Linux `.desktop` `Comment`, installer text). Reads as the app *being* a RA2/YR engine. ✅ applied in working tree. |
| T4 | Product identity | `redalert2/src-tauri/tauri.conf.json:34` | `"longDescription": "A cross-platform TypeScript and WebGL engine for user-provided Red Alert 2, Yuri's Revenge, and compatible mod content."` | `"longDescription": "Open RTS Engine is a cross-platform TypeScript and WebGL engine for user-provided Red Alert 2, Yuri's Revenge, and compatible mod content."` | Long description (Windows installer, macOS `Info.plist` `NSHumanReadableCopyright`, App Store metadata). Adding the brand up front makes the app the subject. ✅ applied in working tree. |
| T5 | Product identity | `redalert2/src-tauri/Cargo.toml:2` | `name = "redalert2-desktop"` | `name = "open-rts-engine-desktop"` | **Rust crate name → binary name.** The produced executable is `redalert2-desktop` / `redalert2-desktop.exe`. Renaming changes the binary filename in every bundle. Safe today (no published build). See [§7](#7-binary-artifact-naming-and-upgrade-safety). |
| T6 | Product identity | `redalert2/src-tauri/Cargo.toml:14` | `name = "redalert2_desktop_lib"` | `name = "open_rts_engine_desktop_lib"` | The `[lib]` name referenced by `main.rs:5` (`redalert2_desktop_lib::run();`). Must change **in lockstep** with T5. |
| T7 | Product identity | `redalert2/src-tauri/Cargo.toml:4` | `description = "Red Alert 2 and Yuri's Revenge desktop engine shell"` | `description = "Open RTS Engine desktop shell"` | Crate description. Metadata only, but ships in `Cargo.toml`/crates.io manifests and SBOMs. |
| T8 | Product identity | `redalert2/src-tauri/Cargo.lock:2462-2463` | `name = "redalert2-desktop"` / `version = "0.1.0-beta.1"` | `name = "open-rts-engine-desktop"` / `version = "0.1.0-beta.1"` | **Must be regenerated** (`cargo build` / `cargo update -p`), not hand-edited. The `version` line is the version SSOT candidate — see [§8](#8-version-single-source-of-truth). |
| T9 | Product identity | `redalert2/src-tauri/src/main.rs:5` | `redalert2_desktop_lib::run();` | `open_rts_engine_desktop_lib::run();` | Follows T6. |
| T10 | Product identity | `redalert2/src-tauri/tauri.conf.json:35-41` | `bundle.icon`: `icons/32x32.png`, `icons/128x128.png`, `icons/128x128@2x.png`, `icons/icon.icns`, `icons/icon.ico` | *replace the PNG/ICNS/ICO content with a neutral Open RTS Engine mark* | The **file paths are fine**; the **pixels** are not. See [§7.3](#73-the-icon-problem-the-highest-risk-item). |
| T11 | Product identity | `redalert2/src-tauri/icons/` (17 files) | C&C Allied-eagle + Soviet-hammer icons at every size, incl. `icon.icns`, `icon.ico`, `StoreLogo.png`, `Square*Logo.png` | Replace all with a neutral Open RTS Engine mark | Windows taskbar/start-menu, macOS Dock/Finder, Linux `.desktop`/AppImage, **and the Microsoft Store tile**. The `StoreLogo.png` is a store-front brand asset. |
| T12 | Compatibility target | `redalert2/src-tauri/src/lib.rs:560` | `"This is not a complete Red Alert 2 / Yuri's Revenge folder. Missing: {}"` | *keep* | Import-validation error naming the user's **game folder** contents. |
| T13 | Compatibility target | `redalert2/src-tauri/src/lib.rs:587-588` | `// actual RA2 install folder and a folder such as Downloads/Red Alert 2/` / `// Red Alert 2/ containing the same core files.` | *keep* | Source comment describing the user's disk layout. |
| T14 | Product identity | `redalert2/src-tauri/src/lib.rs:15` | `const MOD_IMPORT_DIR: &str = "ra2-mod-imports";` | `const MOD_IMPORT_DIR: &str = "open-rts-engine-mod-imports";` | **User-visible as a folder name** inside the app data directory. Low risk to change now (no published build; it is a scratch folder, not user data). See [§7](#7-binary-artifact-naming-and-upgrade-safety). |
| T15 | Compatibility target | `redalert2/src-tauri/src/lib.rs:21` | `const REQUIRED_GAME_FILES: [&str; 3] = ["language.mix", "multi.mix", "ra2.mix"];` | *keep* | Retail MIX filenames. Load-bearing. |
| T16 | Product identity | `redalert2/src-tauri/src/lib.rs:13-14` | `GAME_RES_STAGING_DIR = ".gameres-importing"`, `GAME_RES_BACKUP_PREFIX = ".gameres-previous-"` | *keep* | Generic "gameres" naming; no old brand. Fine as-is. |
| T17 | Product identity | *(absent)* | — | — | **No Tauri application menu, tray icon, or system tray item exists.** Verified: no `Menu`/`Tray`/`set_title`/`WindowBuilder` in `src-tauri/src/*.rs`. Nothing to rename there. The window title (T2) is the only Tauri-supplied user-visible string. |

### 1.3 Android shell

| # | Bucket | File:line | Current value | Proposed value | Notes |
| --- | --- | --- | --- | --- | --- |
| A1 | Product identity | `android/app/src/main/res/values/strings.xml:3` | `<string name="app_name">Red Alert 2</string>` | `<string name="app_name">Open RTS Engine</string>` | **The launcher label under the home-screen icon.** The single most visible branding defect on Android. ✅ applied in working tree. |
| A2 | Compatibility target | `android/app/src/main/res/values/strings.xml:4` | `<string name="app_name_yr">Yuri\'s Revenge</string>` | *keep* | Label of the **disabled-by-default** `LauncherYR` activity-alias (manifest line 55, `android:enabled="false"`). It names the *selected content profile*, not the app. See [§9](#9-do-not-rename--compatibility-target-references-that-must-stay). |
| A3 | Compatibility target | `android/app/src/main/AndroidManifest.xml:55-60` | `.LauncherYR` alias, `android:label="@string/app_name_yr"`, `android:icon="@drawable/app_icon_yr"` | *keep* | Same rationale as A2. |
| A4 | Compatibility target | `android/app/src/main/AndroidManifest.xml:41-46` | `.LauncherRA2` alias, `android:label="@string/app_name"` | *keep* (label now resolves to "Open RTS Engine") | The RA2 alias's label is the *app* label, so fixing A1 fixes it automatically. The alias *name* is an internal class name. |
| A5 | Product identity | `android/app/src/main/AndroidManifest.xml:13-14` | `android:icon="@drawable/app_icon_ra2"` / `android:roundIcon="@drawable/app_icon_ra2"` | *replace the drawable content with a neutral mark* | Home-screen and launcher icon. The **resource name** `app_icon_ra2` is internal; the **pixels** are the problem. See [§7.3](#73-the-icon-problem-the-highest-risk-item). |
| A6 | Product identity | `android/app/src/main/res/drawable/app_icon_ra2.png` | C&C Allied eagle + Soviet hammer-and-sickle composite (1024×1024) | Replace with a neutral Open RTS Engine icon | See [§7.3](#73-the-icon-problem-the-highest-risk-item). |
| A7 | Product identity | `android/app/src/main/res/drawable/app_icon.png` | Identical C&C logo (byte-identical to `app_icon_ra2.png`, sha256 `7f71232a…`) | Replace | Used by `values-v31/styles.xml:11` as `android:windowSplashScreenAnimatedIcon` — the **Android 12+ splash screen**. |
| A8 | Product identity | `android/app/src/main/res/drawable/app_icon_yr.xml:4` | `<bitmap android:src="@drawable/app_icon_ra2" …/>` with a `#3D6A1B9A` overlay | Replace the underlying bitmap | The YR launcher alias icon (a purple-tinted variant of the same franchise logo). |
| A9 | Product identity | `android/app/src/main/java/io/stillm8/rtsengine/MainActivity.kt:491` | `setRequestProperty("User-Agent", "RedAlert2Engine-Android/0.1")` | `setRequestProperty("User-Agent", "OpenRTSEngine-Android/0.1")` | **Sent to every remote host the app downloads from.** A server-side fingerprint of the old brand, and it identifies the app to third parties. Also carries a hardcoded version that will drift — see [§8](#8-version-single-source-of-truth). |
| A10 | Compatibility target | `android/app/src/main/java/io/stillm8/rtsengine/MainActivity.kt:81` | `private fun gameDisplayName(): String = "Red Alert 2 / Yuri's Revenge"` | *keep* | Used at line 974 (`"This is not a complete ${gameDisplayName()} folder. Missing: …"`) and line 1393 (`"${gameDisplayName()} ran out of memory and could not recover."`). Both name the **content the user imported**. |
| A11 | Product identity | `android/app/src/main/java/io/stillm8/rtsengine/MainActivity.kt:1393` | `"${gameDisplayName()} ran out of memory and could not recover.\n\nClose other apps and launch again."` | `"Open RTS Engine ran out of memory and could not recover.\n\nClose other apps and launch again."` | **This one *is* the app talking about itself** — a fatal-renderer-recovery screen shown to the user. It is not about the imported game. Split it out from `gameDisplayName()`. |
| A12 | Product identity | `android/settings.gradle.kts:19` | `rootProject.name = "RedAlert2EngineAndroid"` | `rootProject.name = "OpenRTSEngineAndroid"` | Gradle root project name. Build-log / IDE-visible only, but ships in build metadata and error output. |
| A13 | Compatibility target | `android/app/src/main/java/io/stillm8/rtsengine/MainActivity.kt:49` | `private const val TAG = "RA2"` | *keep* | Logcat tag. Developer-facing, not user-visible. |
| A14 | Compatibility target | `android/app/src/main/java/io/stillm8/rtsengine/MainActivity.kt:53,67-68` | `WEBVIEW_STATE_KEY = "ra2.webview.state"`, `NATIVE_DOWNLOAD_DIR = "ra2-mod-downloads"`, `NATIVE_MOD_IMPORT_DIR = "ra2-mod-imports"` | *keep* | Persistent keys / scratch dirs. Changing them would orphan an existing install's saved WebView state. See [§7](#7-binary-artifact-naming-and-upgrade-safety). |
| A15 | Compatibility target | `android/app/src/main/java/io/stillm8/rtsengine/IconSwitchActivity.kt:26-33` | `uri.scheme.equals("ra2launcher")`, `ComponentName(packageName, "$packageName.LauncherRA2")` | *keep* | Custom URI scheme and alias class names. `ra2launcher` is a **public intent contract** — a third-party launcher could be invoking it. Renaming breaks that contract. |
| A16 | Compatibility target | `android/app/src/main/java/io/stillm8/rtsengine/Ra2WebViewClient.kt:22` | `class Ra2WebViewClient(private val context: Context)` | *keep* | Internal class name. Also referenced from `MainActivity.kt:219`. Not user-visible. |
| A17 | Product identity | `android/app/src/main/res/values/styles.xml:3` and `values-v31/styles.xml:3` | `<style name="Theme.RA2" …>` | `<style name="Theme.OpenRTSEngine" …>` | Android theme resource name. Referenced by `AndroidManifest.xml:16` (`android:theme="@style/Theme.RA2"`). Must be changed in both files plus the manifest reference. Not directly user-visible, but it is shipped package metadata. |
| A18 | Compatibility target | `android/app/src/main/java/io/stillm8/rtsengine/ModImportKeepAliveService.kt:75-76` | `.setContentTitle("Importing game files")` / `.setContentText(text)` | *keep* | Foreground-service notification. Says "game files" — already neutral. |
| A19 | Product identity | `android/app/src/main/assets/.gitkeep` | *(empty)* | — | No raw asset strings in the Android assets tree. |

### 1.4 iOS shell

| # | Bucket | File:line | Current value | Proposed value | Notes |
| --- | --- | --- | --- | --- | --- |
| I1 | Product identity | `ios/Sources/Info.plist:8` | `<string>Open RTS Engine</string>` (for `CFBundleDisplayName`) | *already correct — keep* | Home-screen app name under the icon. Correct already. |
| I2 | Product identity | `ios/project.yml:27` | `CFBundleDisplayName: ${RA2_APP_NAME}` | *keep* | XcodeGen placeholder resolved by `scripts/build-ios.sh:64` (`RA2_APP_NAME="${RA2_APP_NAME:-Open RTS Engine}"`). Correct. |
| I3 | Product identity | `ios/project.yml:28` | `CFBundleShortVersionString: "0.1.0"` | `"0.1.0-beta.1"` | **Disagrees with every other version string.** See [§8](#8-version-single-source-of-truth). Note: CFBundleShortVersionString is normally a 3-dot numeric; Apple accepts a suffix but App Store Connect expects numeric `CFBundleVersion` to increase. |
| I4 | Product identity | `ios/project.yml:29` | `CFBundleVersion: "1"` | `"1"` (keep) / bump per build | Build number. Must be a monotonically increasing integer per upload. Leave the scheme; manage the increment separately. |
| I5 | Product identity | `ios/Sources/Info.plist:20` | `<key>CFBundleShortVersionString</key>` `<string>0.1.0</string>` | `"0.1.0-beta.1"` | Duplicates I3. **Which one wins?** XcodeGen's `info.properties` overwrite the `Info.plist` on `xcodegen generate`, so `project.yml` is the effective source — but the checked-in `Info.plist` is misleading. Pick one; see [§8](#8-version-single-source-of-truth). |
| I6 | Product identity | `ios/Sources/Info.plist:21-22` | `<key>CFBundleVersion</key>` `<string>1</string>` | keep | Build number. |
| I7 | Product identity | `ios/project.yml:1` | `name: RA2` | `name: OpenRTSEngine` | **Xcode project/target name.** Drives `RA2.xcodeproj`, the scheme name `RA2`, and the on-device app icon label. Requires matching updates in `scripts/build-ios.sh:112,116` (`-project "$IOS/RA2.xcodeproj" -scheme RA2`) and `.github/workflows/ci.yml:279-280` (`-project ios/RA2.xcodeproj` / `-scheme RA2`). Safe today — no published App Store build. |
| I8 | Product identity | `ios/project.yml:12` | `targets:` / `RA2:` | `OpenRTSEngine:` | Same change set as I7. |
| I9 | Product identity | `ios/Sources/GameViewController.swift:272` | `Red Alert 2 ran out of memory and could not recover.` | `Open RTS Engine ran out of memory and could not recover.` | **Fatal-recovery notice shown to the user.** It names the *app*, not the imported game. Must change. Contrast with A10/A11, where the Android equivalent is a compatibility-target reference. |
| I10 | Compatibility target | `ios/Sources/GameResourceStore.swift:203` | `"This folder does not contain a complete Red Alert 2 / Yuri's Revenge installation. Missing: "` | *keep* | Import-validation error naming the user's **installation**. |
| I11 | Product identity | `ios/Sources/GameViewController.swift:60` | `window.__RA2_SHELL__ = { platform: 'ios', version: '0.1.0', …` | `version: '0.1.0-beta.1'` | **A third, independent version string**, hardcoded in Swift and injected into the web app. See [§8](#8-version-single-source-of-truth). |
| I12 | Compatibility target | `ios/Sources/BundleSchemeHandler.swift:11` | `static let scheme = "ra2app"` | *keep* | Custom URL scheme. Part of the app's registered scheme surface; renaming it breaks deep links and any existing bookmarks. |
| I13 | Compatibility target | `ios/Sources/GameResourceStore.swift:41` | `.appendingPathComponent("RA2", isDirectory: true)` | *keep* | On-disk directory name for the imported game inside the app sandbox. See [§7](#7-binary-artifact-naming-and-upgrade-safety). |
| I14 | Product identity | `ios/Sources/RA2.entitlements` (filename) | `RA2.entitlements` | `OpenRTSEngine.entitlements` | **Currently inert.** `project.yml:51-55` documents that the entitlements file is *prepared but not wired* (`# NOTE: com.apple.developer.kernel.increased-memory-limit (Sources/RA2.entitlements) is prepared but not wired`). Renaming is cosmetic today; rename it together with I7 for tidiness. |
| I15 | Product identity | `ios/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png` | Yuri-faction "psychic dominator" crest (1024×1024) | Replace with a neutral Open RTS Engine mark | **The iOS home-screen icon.** A distinct faction crest from the C&C franchise — see [§7.3](#73-the-icon-problem-the-highest-risk-item). |
| I16 | Product identity | `ios/Sources/AppDelegate.swift:23` | `UISceneConfiguration(name: "Default", …)` | *keep* | Generic scene name. Not user-visible. |
| I17 | Product identity | `ios/Sources/RA2.entitlements` content | `com.apple.developer.kernel.increased-memory-limit` | *keep* | The entitlement key itself is Apple's, not ours. No brand. |

### 1.5 CI / release / scripts

| # | Bucket | File:line | Current value | Proposed value | Notes |
| --- | --- | --- | --- | --- | --- |
| C1 | Product identity | `.github/workflows/release.yml:1` | `name: Build Red Alert 2 all platforms` | `name: Build Open RTS Engine all platforms` | **The workflow name shown in the Actions UI, in commit statuses, and in the check-run list on the commit.** Users see this next to their release. |
| C2 | Product identity | `.github/workflows/release.yml:219` | `OUTPUT="release-assets/Red-Alert-2-${RELEASE_VERSION}-android.apk"` | `Open-RTS-Engine-${RELEASE_VERSION}-android.apk` | The **APK filename the user downloads.** |
| C3 | Product identity | `.github/workflows/release.yml:221` | `OUTPUT="release-assets/Red-Alert-2-${RELEASE_VERSION}-DEVELOPMENT-${GITHUB_RUN_NUMBER}-android.apk"` | `Open-RTS-Engine-${RELEASE_VERSION}-DEVELOPMENT-${GITHUB_RUN_NUMBER}-android.apk` | Development-APK filename. |
| C4 | Product identity | `.github/workflows/release.yml:351` | `Copy-Item $portable "release-assets/Red-Alert-2-$env:RELEASE_VERSION-windows-x64-portable.exe"` | `Open-RTS-Engine-…-windows-x64-portable.exe` | Windows portable EXE filename. |
| C5 | Product identity | `.github/workflows/release.yml:352` | `Copy-Item $installer.FullName "release-assets/Red-Alert-2-$env:RELEASE_VERSION-windows-x64-setup.exe"` | `Open-RTS-Engine-…-windows-x64-setup.exe` | NSIS installer filename. |
| C6 | Product identity | `.github/workflows/release.yml:488-489` | `cp "$DMG" "release-assets/Red-Alert-2-${RELEASE_VERSION}-macOS-${ARCH}.dmg"` and `…-macOS-${ARCH}.app.zip` | `Open-RTS-Engine-…` | macOS DMG and app-zip filenames. |
| C7 | Product identity | `.github/workflows/release.yml:572-574` | `Red-Alert-2-…-linux-x64.AppImage` / `.deb` / `.rpm` | `Open-RTS-Engine-…` | Linux package filenames. |
| C8 | Product identity | `.github/workflows/release.yml:578-582` | `cp "$BINARY" "release-assets/Red-Alert-2-${RELEASE_VERSION}-linux-x64"`, `tar … "Red-Alert-2-${RELEASE_VERSION}-linux-x64.tar.gz"`, and the `grep -Fq` verification on line 582 | `Open-RTS-Engine-…` | Raw Linux binary + tarball filenames. **Line 582 asserts the old name — must change together.** |
| C9 | Product identity | `.github/workflows/release.yml:612,614,618-627` | `ANDROID_ARTIFACT="Red-Alert-2-…"`, and the 11-entry `required=( … )` array listing every `Red-Alert-2-…` artifact | `Open-RTS-Engine-…` | The **checksum job's required-artifact manifest**. It hard-fails the release if any name is missed. This is the single highest-leverage edit in the workflow: miss one entry and the release job fails. |
| C10 | Product identity | `.github/workflows/release.yml:234` | `-dname "CN=Red Alert 2 Development Build,O=StillM8,C=PK"` | `-dname "CN=Open RTS Engine Development Build,O=StillM8,C=PK"` | **Subject DN of the temporary Android development keystore.** Appears in the APK's signer certificate and in `apksigner verify` output. Visible in the Android app-info screen for dev builds. |
| C11 | Product identity | `.github/workflows/release.yml:671` | `Cross-platform Red Alert 2 / Yuri's Revenge engine build.` | `Open RTS Engine build — a cross-platform engine for user-provided Red Alert 2, Yuri's Revenge and compatible mod content.` | **The GitHub Release body.** Visible on the release page. |
| C12 | Product identity | `.github/workflows/release.yml:677,681` | `--title "Red Alert 2 $VERSION"` | `--title "Open RTS Engine $VERSION"` | **The GitHub Release title.** The headline of the release page. |
| C13 | Product identity | `.github/workflows/release.yml:23` | `- "ra2-v*"` (tag trigger) | *keep, optionally add* `- "openrts-v*"` | Tag-pattern trigger. The `ra2-v*` pattern is a **public tag convention**; the release job also accepts `engine-v*` (line 24). `engine-v*` is already the neutral form. Keep both for compatibility; the neutral one already exists. |
| C14 | Product identity | `.github/workflows/release.yml:68` | `if [[ "$TAG" != "ra2-v${VERSION}" && "$TAG" != "engine-v${VERSION}" ]]; then` | *keep both* | Same rationale as C13. |
| C15 | Product identity | `.github/workflows/release.yml:63` | `VERSION="$(python3 -c 'import json; print(json.load(open("redalert2/src-tauri/tauri.conf.json"))["version"])')"` | *keep — this is the de-facto version SSOT* | **The release pipeline already reads the version from `tauri.conf.json`.** Excellent — see [§8](#8-version-single-source-of-truth). |
| C16 | Product identity | `.github/workflows/release.yml:333` | `$portable = "src-tauri/target/x86_64-pc-windows-msvc/release/redalert2-desktop.exe"` | `…/release/open-rts-engine-desktop.exe` | Path to the built binary. Depends on T5. |
| C17 | Product identity | `.github/workflows/release.yml:483` | `BINARY="$APP/Contents/MacOS/redalert2-desktop"` | `BINARY="$APP/Contents/MacOS/open-rts-engine-desktop"` | Path inside the `.app` bundle. Depends on T5. |
| C18 | Product identity | `.github/workflows/release.yml:575` | `BINARY="src-tauri/target/release/redalert2-desktop"` | `src-tauri/target/release/open-rts-engine-desktop` | Same. |
| C19 | Product identity | `.github/workflows/release.yml:249,356,495,586,599,639,655` | Artifact/upload names `ra2-android`, `ra2-windows-x64`, `ra2-macos-*`, `ra2-linux-x64`, `ra2-checksums`, download `pattern: ra2-*` | `openrts-android`, … / `pattern: openrts-*` | **Internal CI artifact names.** Not user-visible, but they are the download-pattern the checksum and publish jobs glob (`pattern: ra2-*`, lines 599 and 655). If the upload names change, the glob must change too, or the publish job finds zero files. |
| C20 | Product identity | `.github/workflows/ci.yml:251-252` | `RA2_APP_NAME: Open RTS Engine` / `RA2_BUNDLE_ID: io.stillm8.openrtsengine.ci` | `RA2_BUNDLE_ID: io.stillm8.rtsengine.ci` | **Identifier inconsistency.** CI uses `io.stillm8.openrtsengine.ci` while `scripts/build-ios.sh:63` uses `io.stillm8.rtsengine.ios` and `ios/project.yml:3` uses `bundleIdPrefix: io.stillm8`. Two different roots: `openrtsengine` vs `rtsengine`. Pick one — recommend **`rtsengine`** to match the stated `io.stillm8.rtsengine` target. |
| C21 | Product identity | `scripts/build-ios.sh:63` | `export RA2_BUNDLE_ID="${RA2_BUNDLE_ID:-io.stillm8.rtsengine.ios}"` | *keep* | Matches the stated target. Correct. |
| C22 | Product identity | `scripts/build-ios.sh:64` | `export RA2_APP_NAME="${RA2_APP_NAME:-Open RTS Engine}"` | *keep* | Correct. |
| C23 | Product identity | `scripts/build-android.sh:38-46` | `APK_NAME="app-${BUILD_TYPE}.apk"` / `app-release-unsigned.apk`; `PACKAGE_NAME=io.stillm8.rtsengine` (release) / `io.stillm8.rtsengine.debug` | *keep* | Correct. `applicationId` already `io.stillm8.rtsengine`; the `.debug` suffix is a standard Play Store convention for the debug variant. |
| C24 | Product identity | `scripts/build-android.sh:38` | `APK_NAME="app-${BUILD_TYPE}.apk"` | *optional:* `Open-RTS-Engine-${BUILD_TYPE}.apk` | Local build artifact name; the CI-renamed artifact (C2/C3) is what users actually download. Optional. |
| C25 | Product identity | `scripts/build-ios.sh:112,116` | `-project "$IOS/RA2.xcodeproj" -scheme RA2` | Update if I7/I8 rename the Xcode project | Follows the Xcode project rename. |
| C26 | Compatibility target | `scripts/setup.sh:3,8,34-46,57,65,67` | Retail install-path detection (`Command & Conquer Red Alert 2`, `ra2.mix`, `ra2md.mix`) and prompts | *keep* | Script points at the **user's retail game install**. |
| C27 | Compatibility target | `wasm/bink-decoder/Cargo.toml:2` | `name = "ra2-bink-decoder"` | *keep* | Internal crate name for the Bink video decoder. Not shipped under the app brand; renaming has no user benefit. |
| C28 | Compatibility target | `redalert2/public/res/img/ra2-loading.png`, `yr-loading.png` | File names + retail loading-screen art | *keep the file names*; the art is retail content shown behind the splash | Loading screens are explicitly named in the task as **compatibility-target** references. See [§9](#9-do-not-rename--compatibility-target-references-that-must-stay). |
| C29 | Product identity | `redalert2/public/res/menulogo.png` | C&C "RED ALERT 2" wordmark (400×44) | Replace with a neutral Open RTS Engine wordmark | **Loaded as `--res-menu-logo` (`GameRes.ts:743, 828-829, 849`) and rendered in the main menu.** This is the in-app logo — squarely product identity. See [§7.3](#73-the-icon-problem-the-highest-risk-item). |
| C30 | Product identity | `README.md:1` | `# Open RTS Engine` | *already correct — keep* | Reference implementation of the intended brand. |
| C31 | Product identity | `THIRD-PARTY-NOTICES.md:30-36` | "The distributable application uses the neutral name **Open RTS Engine** and platform identifiers under `io.stillm8.rtsengine`." | *already correct — keep* | The project's own stated identity policy. |

### 1.6 Documentation that is already correct (no action)

These already state the intended brand and must **not** be "corrected" back to the old name:

- `README.md:1-20` — title, intro, and the explicit identity-policy paragraph.
- `THIRD-PARTY-NOTICES.md:28-40` — "Application identity" section.
- `docs/TauriBeta.md:65-87` — "Release identity and known gap"; already flags the mismatch and names the owner.
- `ios/README.md:84-87` — "The public application name is **Open RTS Engine**." Also correctly notes that changing the bundle ID creates a new iOS application.
- `android/README.md:51-53` — already flags that the label says Red Alert 2 and must be aligned.
- `scripts/build-ios.sh:61-64` — the "One product identity" comment block.

> **Doc debt (not a branding leak, but worth flagging):** `docs/TauriBeta.md:69-75` still lists
> `Tauri productName and window title | Red Alert 2` and `Release artifact prefix | Red-Alert-2-`.
> Those rows must be updated **after** the code changes land, or the doc will misdescribe
> the shipped build. The same applies to `docs/ReleaseCI.md:42` ("Actions → Build Red Alert 2
> all platforms"), which names the workflow — that reference changes when C1 is applied.

---

## 2. Web / engine — detail

### 2.1 What is user-visible in the web app

| Surface | Location | Verdict |
| --- | --- | --- |
| Browser tab title | `index.html:5` | **Rename.** |
| SEO metadata | `index.html:6-8` | **Rename / rewrite.** |
| Favicon | `index.html:9` → `/vite.svg` (404) | **Fix + ship a neutral favicon.** |
| Main-menu video fallback text | `MenuVideo.tsx:54` | **Rename.** |
| Storage-browser heading | `GameResourcesViewer.tsx:68` | **Rename.** |
| Credits fallback team name | `CreditsScreen.ts:95,97` | **Rename.** |
| Map-import file-picker filter | `MapSelScreen.ts:263` | **Expand to "Red Alert 2 Map"** (file origin, not app name). |
| In-app logo wordmark | `public/res/menulogo.png` | **Replace.** |
| Locale strings | `public/res/locale/en-US.json`, `zh-CN.json` | **Keep** — all brand mentions are import-flow / map-origin / retail-CSF references. |
| Version readout in main menu | `MainMenu.ts:211-218` (fed by `Application.getVersion()` → `version.ts`) | Already driven by `version.ts`; fixed by the version SSOT change. |

### 2.2 What is *not* user-visible and should not be churned

- `redalert2/src/engine/EngineType.ts:5` / `Engine.ts:50` — `RedAlert2 = 3` enum member.
- `redalert2/src/game/SideType.ts:7` — `Yuri = 4` — the **in-game faction**, part of the
  game's rules, not the app's identity.
- `redalert2/src/index.html:16` `#ra2web-root` and every `ra2web.*` localStorage key
  (`GeneralOpts.tsx:45,159,161`) — internal contracts.
- `redalert2/src/engine/gfx/FrustumCuller.ts:7` — `Symbol.for('__ra2web_box')`.
- `redalert2/src/engine/GameProfile.ts` — the whole `GAME_PROFILES` map is a **content-profile**
  registry; `ra2` / `yr` / `mental-omega` are the user's games and mods.
- All `useYuriArt` / `bkgd{size}y.shp` / `uibkgdy.pal` / `radary.pal` / `YURI_RADAR_PAL_HASH`
  identifiers — retail art-file names and palette selection.
- `@ra2web/pcxfile` and `@ra2web/wavefile` npm dependencies — upstream package names.
- `redalert2/src/network/` WOL/GServ/ladder clients — upstream service integrations.

---

## 3. Tauri desktop — detail

### 3.1 User-visible surfaces (complete)

| Surface | Source of truth | Current | Verdict |
| --- | --- | --- | --- |
| Window title bar | `tauri.conf.json:15` `app.windows[0].title` | `Red Alert 2` | **Rename.** |
| Taskbar / Start menu / `.desktop` name | `tauri.conf.json:3` `productName` | `Red Alert 2` | **Rename.** |
| Installed-app name in bundle metadata | `productName` | `Red Alert 2` | **Rename.** |
| Installer / package short description | `bundle.shortDescription` | `A cross-platform Red Alert 2 and Yuri's Revenge engine` | **Rewrite.** |
| Installer / package long description | `bundle.longDescription` | `A cross-platform TypeScript and WebGL engine for user-provided …` | **Rewrite** (add brand up front). |
| Application icon (all sizes) | `bundle.icon` → `src-tauri/icons/` | C&C franchise logo | **Replace.** |
| Binary filename | `Cargo.toml:2` package name | `redalert2-desktop` | **Rename.** |
| Linux `.deb` / `.rpm` / AppImage filename | CI | `Red-Alert-2-…` | **Rename.** |
| Import-folder validation error | `lib.rs:560` | `This is not a complete Red Alert 2 / Yuri's Revenge folder. Missing: …` | **Keep** (compatibility target). |

**Verified absent:** the Tauri shell registers **no application menu, no tray icon, no
system-tray menu item, and no additional windows**. `src-tauri/src/lib.rs` builds the
app with `tauri::Builder::default()` plus the dialog plugin, two custom URI-scheme
protocols (`gameres`, `modres`), and three commands
(`import_game_directory`, `import_mod_source`, `delete_mod_import`). There is nothing
menu-like to rename.

### 3.2 Why the binary rename is safe now

The Rust package name is what produces the executable name. Renaming
`redalert2-desktop` → `open-rts-engine-desktop` changes:

- the binary inside the `.app` bundle (`Contents/MacOS/`),
- the portable `.exe` on Windows,
- the raw Linux ELF,
- the `Cargo.lock` package entry,
- the `[lib]` name and the `main.rs` call site.

All of these are internal to the build. **No published build exists** (see [§7](#7-binary-artifact-naming-and-upgrade-safety)),
so no updater, installer registry entry, or user shortcut depends on the old name.

---

## 4. Android — detail

### 4.1 The two launcher aliases

`AndroidManifest.xml` declares **two** `activity-alias` entries for `MAIN`/`LAUNCHER`:

| Alias | Label | Icon | Enabled |
| --- | --- | --- | --- |
| `.LauncherRA2` (line 41) | `@string/app_name` → *"Red Alert 2"* at HEAD | `@drawable/app_icon_ra2` | `true` |
| `.LauncherYR` (line 55) | `@string/app_name_yr` → *"Yuri's Revenge"* | `@drawable/app_icon_yr` | `false` |

The **YR alias is disabled by default** and is toggled at runtime by
`IconSwitchActivity.kt`, which is reached via the custom URI scheme
`ra2launcher://…?profile=ra2|yr` (manifest line 36). This is a deliberate
content-profile mechanism: the launcher icon and label follow the **content the
player selected**, exactly as `README.md:32-36` describes ("There are no separate
application builds for Red Alert 2, Yuri's Revenge, or each mod").

**Consequence for the rename:** fixing `app_name` (A1) automatically changes the
`.LauncherRA2` alias label, because that alias references `@string/app_name`.
`app_name_yr` (A2) stays as-is — it names the *content profile*, matching the
`.LauncherYR` alias semantics.

### 4.2 Android user-visible strings — complete list

| String | Location | Verdict |
| --- | --- | --- |
| App label under the icon | `strings.xml:3` (`app_name`) | **Rename.** |
| YR profile alias label | `strings.xml:4` (`app_name_yr`) | **Keep.** |
| Import-failure toast | `MainActivity.kt:974` — `"This is not a complete Red Alert 2 / Yuri's Revenge folder. Missing: …"` | **Keep.** |
| Fatal renderer-recovery screen | `MainActivity.kt:1393` — `"Red Alert 2 / Yuri's Revenge ran out of memory and could not recover."` | **Rename** → "Open RTS Engine". |
| Foreground-service notification title | `ModImportKeepAliveService.kt:75` — `"Importing game files"` | Already neutral. |
| HTTP `User-Agent` header | `MainActivity.kt:491` — `"RedAlert2Engine-Android/0.1"` | **Rename.** |
| Launcher/theme resources | `styles.xml:3`, `values-v31/styles.xml:3` — `Theme.RA2` | Rename (package metadata). |
| Splash-screen icon (Android 12+) | `values-v31/styles.xml:11` → `@drawable/app_icon` | **Replace pixels.** |

### 4.3 What is *not* user-visible on Android

`TAG = "RA2"` (logcat), the `ra2launcher` URI scheme (external contract),
`ra2.webview.state` (persisted WebView state key), `ra2-mod-downloads` /
`ra2-mod-imports` (scratch directories), and the `Ra2WebViewClient` class name.
`IconSwitchActivity` reads `profile` from the URI and toggles alias `enabled` flags —
it does not touch labels or icons, so no code change is required there.

---

## 5. iOS — detail

### 5.1 Current state — the best-aligned shell

| Item | Value | Verdict |
| --- | --- | --- |
| `CFBundleDisplayName` (`Info.plist:8`) | `Open RTS Engine` | **Correct.** |
| `CFBundleDisplayName` template (`project.yml:27`) | `${RA2_APP_NAME}` → `Open RTS Engine` | **Correct.** |
| Bundle id (`project.yml:58`) | `${RA2_BUNDLE_ID}` → `io.stillm8.rtsengine.ios` | **Correct.** |
| `bundleIdPrefix` (`project.yml:3`) | `io.stillm8` | **Correct.** |
| `CFBundleShortVersionString` | `0.1.0` (both `project.yml:28` and `Info.plist:20`) | **Wrong version** — see [§8](#8-version-single-source-of-truth). |
| `CFBundleVersion` | `1` | Keep. |
| Xcode project / target / scheme name | `RA2` | Rename (I7, I8). |
| Injected shell version | `GameViewController.swift:60` → `'0.1.0'` | **Wrong version** — see [§8](#8-version-single-source-of-truth). |
| Fatal-recovery notice | `GameViewController.swift:272` | **Rename.** |
| Import-validation error | `GameResourceStore.swift:203` | **Keep.** |
| `ra2app://` URL scheme | `BundleSchemeHandler.swift:11` | **Keep** (deep-link surface). |
| On-disk `RA2` directory | `GameResourceStore.swift:41` | **Keep** (see [§7](#7-binary-artifact-naming-and-upgrade-safety)). |
| App icon | Yuri crest PNG | **Replace.** |

### 5.2 The Xcode-rename change set

Renaming `ios/project.yml:1` (`name: RA2`) and `ios/project.yml:12` (`RA2:`) to
`OpenRTSEngine` requires these coordinated updates:

1. `ios/project.yml:1` → `name: OpenRTSEngine`
2. `ios/project.yml:12` → `OpenRTSEngine:`
3. `scripts/build-ios.sh:112` → `-project "$IOS/OpenRTSEngine.xcodeproj" -scheme OpenRTSEngine`
4. `scripts/build-ios.sh:116` → same
5. `.github/workflows/ci.yml:279` → `-project ios/OpenRTSEngine.xcodeproj`
6. `.github/workflows/ci.yml:280` → `-scheme OpenRTSEngine`
7. `ios/project.yml:52` → `# RA2.entitlements` → `# OpenRTSEngine.entitlements` (comment only)
8. `ios/project.yml:55` → `entitlements: { path: Sources/OpenRTSEngine.entitlements }` (comment only, currently inert)
9. `ios/Sources/RA2.entitlements` → `ios/Sources/OpenRTSEngine.entitlements` (git mv)

`ios/README.md:116` references `Sources/BundleSchemeHandler.swift` in a table and is
unaffected.

---

## 6. Icon / artwork — the trademark gap

This deserves its own section because it is the finding with the highest legal
exposure and it is **not a string**.

| Asset | Path | Content | Product identity? |
| --- | --- | --- | --- |
| Desktop master icon | `redalert2/src-tauri/icons/icon.png` (512×512) | Allied eagle + Soviet hammer-and-sickle over a red star | **YES** |
| Desktop size set | `redalert2/src-tauri/icons/{32x32,64x64,128x128,128x128@2x}.png` | Same artwork, rasterised | **YES** |
| Desktop `.icns` | `redalert2/src-tauri/icons/icon.icns` | macOS bundle icon | **YES** |
| Desktop `.ico` | `redalert2/src-tauri/icons/icon.ico` | Windows executable + installer icon | **YES** |
| Windows Store tile | `redalert2/src-tauri/icons/StoreLogo.png` | Microsoft Store brand asset | **YES** |
| Windows Store tiles | `redalert2/src-tauri/icons/Square*Logo.png` (8 files) | Store listing tiles | **YES** |
| Android launcher icon | `android/app/src/main/res/drawable/app_icon_ra2.png` | Same artwork; **byte-identical** to `app_icon.png` (sha256 `7f71232a85ad…`) | **YES** |
| Android splash icon | `android/app/src/main/res/drawable/app_icon.png` | Same artwork | **YES** |
| Android YR alias icon | `android/app/src/main/res/drawable/app_icon_yr.xml` | Same artwork + `#3D6A1B9A` overlay | **YES** |
| iOS app icon | `ios/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png` | **Yuri-faction "psychic dominator" crest** (distinct from the desktop/Android art) | **YES** |
| In-app wordmark | `redalert2/public/res/menulogo.png` (400×44) | C&C **"RED ALERT 2"** wordmark | **YES** |

`menulogo.png` is loaded from the VFS and exposed as the CSS variable
`--res-menu-logo` (`GameRes.ts:743, 828-829, 849`), i.e. it is rendered inside the
running game UI — it is the app's logo, not game content.

**Recommendation:** commission a neutral "Open RTS Engine" mark (geometric /
abstract RTS motif, no faction emblems, no C&C typography) and regenerate the full
icon matrix from it. Because the desktop, Android and iOS icons are three *different*
pieces of franchise artwork today, this is also an opportunity to unify them under
one mark.

### 6.1 Status after the concurrent implementation pass

A `scripts/generate-brand-assets.py` generator was added and the following were
regenerated with a **neutral geometric mark** (concentric command-range rings around
a chevron, teal on a dark field — deliberately not red/blue/gold faction colours and
not imitating any publisher logo):

| Asset | Status |
| --- | --- |
| `redalert2/src-tauri/icons/*.png` (incl. `icon.png`, `32x32`, `64x64`, `128x128`, `128x128@2x`) | ✅ replaced |
| `redalert2/src-tauri/icons/Square*Logo.png` (8 store tiles), `StoreLogo.png` | ✅ replaced |
| `redalert2/src-tauri/icons/icon.icns`, `icon.ico` | ⚠️ **not verified** — the generator writes PNGs; the `.icns`/`.ico` binaries must be regenerated from the new PNG (`tauri icon`) or they will still carry the old artwork. **Verify before release.** |
| `android/.../drawable/app_icon.png`, `app_icon_ra2.png` | ✅ replaced (both now the same neutral mark) |
| `android/.../drawable/app_icon_yr.xml` | ⚠️ references `@drawable/app_icon_ra2` → inherits the new mark; the `#3D6A1B9A` purple overlay remains |
| `ios/.../AppIcon.appiconset/AppIcon.png` | ✅ replaced |
| `redalert2/public/res/img/ra2-loading.png`, `yr-loading.png` | ✅ replaced with a neutral loading screen |
| **`redalert2/public/res/menulogo.png`** | ❌ **NOT replaced — still the "RED ALERT 2" wordmark (sha256 `9533d714…`, 400×44).** This is the app's logo rendered inside the running game via `--res-menu-logo`. **Highest-priority remaining artwork item.** |

> **Note on the loading screens.** `ra2-loading.png` / `yr-loading.png` are named in
> the task brief as *compatibility-target* references. Their **filenames and their
> role** (per-profile splash art) should stay, but the *content* was retail artwork
> and replacing it with a neutral screen is a branding/licensing improvement, not a
> rename. This is why both can be true at once: keep the names, change the pixels.
> The same reasoning applies to `menulogo.png` — but there the *name* is generic
> (`menulogo`), so only the pixels needed changing, and that is still outstanding.

---

## 7. Binary / artifact naming and upgrade safety

### 7.1 The identifier set

| Platform | Kind | Current value | Target | Notes |
| --- | --- | --- | --- | --- |
| Web | npm package name | `redalert2-web` (`redalert2/package.json:2`) | `open-rts-engine-web` | `private: true`; never published. Cosmetic. |
| Web | DOM root id | `ra2web-root` (`index.html:16`) | *keep* | Internal contract. |
| Desktop | Tauri identifier | `io.stillm8.rtsengine.desktop` (`tauri.conf.json:5`) | **keep** | Already correct. |
| Desktop | Rust package / binary | `redalert2-desktop` (`Cargo.toml:2`) | `open-rts-engine-desktop` | See below. |
| Desktop | Rust lib | `redalert2_desktop_lib` (`Cargo.toml:14`) | `open_rts_engine_desktop_lib` | Must move with the package name. |
| Desktop | Rust crate metadata | `redalert2-desktop` (`Cargo.lock:2462`) | regenerate | `cargo build` rewrites it. |
| Android | `namespace` | `io.stillm8.rtsengine` (`build.gradle.kts:7`) | **keep** | Correct. |
| Android | `applicationId` | `io.stillm8.rtsengine` (`build.gradle.kts:15`) | **keep** | Correct. |
| Android | Debug `applicationIdSuffix` | `.debug` (`build.gradle.kts:31`) | **keep** | Standard Play convention; lets debug and release coexist. |
| iOS | `bundleIdPrefix` | `io.stillm8` (`project.yml:3`) | **keep** | Correct. |
| iOS | Bundle id | `io.stillm8.rtsengine.ios` (`build-ios.sh:63`) | **keep** | Correct. |
| iOS | CI bundle id | `io.stillm8.openrtsengine.ci` (`ci.yml:252`) | `io.stillm8.rtsengine.ci` | **Inconsistent root** — `openrtsengine` vs `rtsengine`. Fix. |
| Android | HTTP `User-Agent` | `RedAlert2Engine-Android/0.1` | `OpenRTSEngine-Android/<version>` | Brand + a hardcoded version. |
| — | Artifact filename prefix | `Red-Alert-2-` | `Open-RTS-Engine-` | The user-visible download name. |

**Consistency verdict:** the *bundle/app* identifiers are already mutually consistent
and correct (`io.stillm8.rtsengine.desktop`, `io.stillm8.rtsengine`,
`io.stillm8.rtsengine.ios`, `io.stillm8` prefix). The two outliers are the
**CI-only** iOS bundle id (`io.stillm8.openrtsengine.ci`) and the **Rust crate /
binary name** (`redalert2-desktop`). The artifact filename prefix
(`Red-Alert-2-`) is inconsistent with all of them.

### 7.2 Is it safe to change the identifiers now? — **Yes**

Evidence gathered:

| Check | Command | Result |
| --- | --- | --- |
| Published GitHub Releases | `gh api repos/StillM8/RedAlert2-Engine/releases` | `[]` — **none** |
| Specific tag release | `gh release view engine-v0.1.0-beta.1` | `release not found` |
| Local git tags | `git tag -l` | `engine-v0.1.0-beta.1` — a tag exists, but **no release object was ever created from it** |
| Tag commit | `git show --stat engine-v0.1.0-beta.1` | `61207a3 Trigger engine release` touching only `.github/release-trigger.txt` — a trigger file, not a published build |
| `release-trigger.txt` content | `cat .github/release-trigger.txt` | empty |

**Conclusion:** there is **no published build on any platform**. No user has ever
installed an app with `identifier = io.stillm8.rtsengine.desktop` or
`applicationId = io.stillm8.rtsengine` from a release, so there is no upgrade path
to break. Changing the Tauri identifier, the Android `applicationId`, or the iOS
bundle id is **safe today**.

`ios/README.md:86-87` already states the rule: *"Changing the bundle ID creates a
new iOS application and does not migrate the previous bundle's data."* That is the
correct model, and today it costs nothing.

**Caveats — what would make a change unsafe later:**

1. **Android `applicationId`** — changing it makes Play treat the app as a *new
   listing*; existing installs are orphaned and users must reinstall (no in-place
   update). `versionCode` must also increase monotonically; the release workflow
   currently sets it from `$GITHUB_RUN_NUMBER` (`release.yml:206`), which is
   already monotonically increasing per workflow run.
2. **iOS bundle id** — a new App Store Connect record; the old one must be
   deprecated, and TestFlight/TestFlight groups must be re-pointed.
3. **Tauri identifier** — on macOS this becomes the bundle identifier; changing it
   changes the app's Bundle ID and breaks notarisation/signing continuity and any
   existing macOS "open with" associations. On Windows/Linux it is mostly cosmetic.
4. **On-disk paths** — the following must **not** be renamed without a migration,
   because they carry user state: `ra2-mod-downloads`, `ra2-mod-imports`,
   `ra2.webview.state` (Android), the `ra2app://` URL scheme (iOS),
   `ra2-mod-imports` (`lib.rs:15`, desktop), and the `RA2` on-disk directory
   (`GameResourceStore.swift:41`, iOS). These are *content* paths, not brand paths —
   renaming them orphans a user's imported game files on upgrade. **Keep them.**
5. **The `ra2launcher` Android intent scheme** is an external contract; renaming it
   breaks third-party launchers that invoke it.

### 7.3 The icon problem — the highest-risk item

See [§6](#6-icon--artwork--the-trademark-gap). Every shipped application icon is
C&C franchise artwork (Allied eagle, Soviet hammer-and-sickle, Yuri crest) plus the
"RED ALERT 2" wordmark in the in-app logo. Renaming strings does **not** address
this. `THIRD-PARTY-NOTICES.md:38-40` is explicit that the identity change "is not a
copyright or trademark clearance"; the icons are the items where that caveat bites
hardest.

---

## 8. Version single source of truth

### 8.1 Current state — five locations, three different values

| # | Location | Value at HEAD | Notes |
| --- | --- | --- | --- |
| V1 | `redalert2/src/version.ts:1` | `0.0.1` | **The engine's version**, shown in the main menu and used as the CDN resource cache-buster (`GameRes.ts:746` — `` `${filename}?v=${this.appVersion}` ``). ✅ applied in working tree → `0.1.0-beta.1`; still not *derived*, still hand-maintained. |
| V2 | `redalert2/src-tauri/tauri.conf.json:4` | `0.1.0-beta.1` | The **de-facto release SSOT** — the CI release job reads the version from here (`release.yml:63`). |
| V3 | `redalert2/src-tauri/Cargo.toml:3` | `0.1.0-beta.1` | Rust package version. |
| V4 | `redalert2/src-tauri/Cargo.lock:2463` | `0.1.0-beta.1` | Generated from V3. |
| V5 | `android/app/build.gradle.kts:22-24` | `.orElse("0.0.1")` | Android `versionName` fallback. In CI it is overridden by `-PreleaseVersionName="$RELEASE_VERSION"` (`release.yml:206`), so CI is correct; a **local** release build silently produces `0.0.1`. |
| V6 | `android/app/build.gradle.kts:18-21` | `versionCode` ← `releaseVersionCode` property, default `1` | In CI it is `$GITHUB_RUN_NUMBER` (`release.yml:206`). |
| V7 | `ios/project.yml:28` | `CFBundleShortVersionString: "0.1.0"` | **Third distinct value.** |
| V8 | `ios/project.yml:29` | `CFBundleVersion: "1"` | Build number. |
| V9 | `ios/Sources/Info.plist:20` | `0.1.0` | Duplicate of V7. |
| V10 | `ios/Sources/GameViewController.swift:60` | `version: '0.1.0',` | **Fourth distinct value**, hardcoded in Swift and injected into the web app at document start. |
| V11 | `redalert2/package.json:4` | `"version": "0.0.0"` | **Fifth distinct value.** `private: true`, so unused — but misleading. |
| V12 | `android/app/src/main/java/io/stillm8/rtsengine/MainActivity.kt:491` | `"RedAlert2Engine-Android/0.1"` | **Sixth** — a version inside a `User-Agent` string. |
| V13 | `.github/workflows/release.yml:63` | *reads* `tauri.conf.json["version"]` | The CI version resolver. **Already the right shape.** |

**Failure modes today:**
- The web app reports `0.0.1` to the user while the release is `0.1.0-beta.1`.
- `Engine.getVersion()` (`Engine.ts:234-236`) truncates to major.minor →
  `0.0` from `0.0.1`, but `0.1` from `0.1.0-beta.1`. The visible in-menu version
  depends on which file was updated — a coin flip.
- A local Android release APK is labelled `0.0.1`.
- The iOS shell tells the web app it is `0.1.0`.

### 8.2 Recommended scheme

**Authoritative file: `redalert2/src-tauri/tauri.conf.json` → `version`.**

Rationale: it is *already* the de-facto source — `release.yml:63` reads it, the
release tag must match it (`release.yml:68`), and `docs/ReleaseCI.md:26-28` and
`docs/TauriBeta.md:84-86` both instruct maintainers to bump it. Making it
authoritative requires **no CI change at all**.

**Derivation rule:** every other location derives from `tauri.conf.json["version"]`
at build time. No hand-maintained duplicates.

```
                         redalert2/src-tauri/tauri.conf.json  →  "version"
                                    │
        ┌───────────────┬───────────┼─────────────┬──────────────────┐
        ▼               ▼           ▼             ▼                  ▼
   Cargo.toml      Cargo.lock   release.yml   android/build.gradle   ios/project.yml
   (cargo build   (generated)  (reads it →      (gradle property     (xcodegen /
                   + version)     tag + artifact    → versionName)      build script)
                                    names)
```

#### Concrete per-file changes for a release versioned `0.1.0-beta.1`

| File | Field | Current | Becomes | Mechanism |
| --- | --- | --- | --- | --- |
| `redalert2/src-tauri/tauri.conf.json` | `version` | `0.1.0-beta.1` | **`0.1.0-beta.1`** — **authoritative, edit here** | Manual |
| `redalert2/src-tauri/Cargo.toml` | `package.version` | `0.1.0-beta.1` | `0.1.0-beta.1` | **Manual today → automate (see below)** |
| `redalert2/src-tauri/Cargo.lock` | `redalert2-desktop` → `open-rts-engine-desktop` entry `version` | `0.1.0-beta.1` | `0.1.0-beta.1` | **Generated** — `cargo build` |
| `redalert2/src/version.ts` | `version` | `0.0.1` | `0.1.0-beta.1` | **Generated** (Vite `define`) or manual |
| `redalert2/package.json` | `version` | `0.0.0` | `0.1.0-beta.1` | Generated / manual; `private: true`, low stakes |
| `android/app/build.gradle.kts` | `versionName` fallback | `0.0.1` | `0.1.0-beta.1` | Gradle property `-PreleaseVersionName`; CI already passes it. **Change the fallback** so local builds match. |
| `android/app/build.gradle.kts` | `versionCode` | `1` | monotonically increasing | Keep the CI `$GITHUB_RUN_NUMBER` source; never reuse. |
| `ios/project.yml` | `CFBundleShortVersionString` | `0.1.0` | `0.1.0-beta.1` | Set from `$RA2_APP_VERSION` env, defaulted in `build-ios.sh` |
| `ios/project.yml` | `CFBundleVersion` | `1` | increment per upload | Keep manual (Apple requires a monotonic integer) |
| `ios/Sources/Info.plist` | `CFBundleShortVersionString` | `0.1.0` | `0.1.0-beta.1` | **Generated** by `xcodegen generate` from `project.yml` — or delete the duplicate keys and let XcodeGen own them |
| `ios/Sources/GameViewController.swift:60` | injected `version: '0.1.0'` | `0.1.0` | `0.1.0-beta.1` | Read `Bundle.main.infoDictionary["CFBundleShortVersionString"]` at runtime — **do not hardcode** |
| `android/.../MainActivity.kt:491` | `User-Agent` | `RedAlert2Engine-Android/0.1` | `OpenRTSEngine-Android/0.1.0-beta.1` | Read `BuildConfig.VERSION_NAME` |
| `redalert2/src/engine/Engine.ts:234-236` | `getVersion()` truncation | — | keep, but fix the input | See note below |

**Recommended mechanisation (smallest useful change):**

1. **`tauri.conf.json` stays authoritative.** Nothing about the release pipeline
   changes — `release.yml:63` already reads it.
2. **`tauri.conf.json` → `Cargo.toml`:** add a tiny pre-build sync, or keep them
   manual but add a CI assertion:
   ```bash
   # in release.yml, right after line 63
   TAURI_VERSION="$(python3 -c 'import json;print(json.load(open("redalert2/src-tauri/tauri.conf.json"))["version"])')"
   CARGO_VERSION="$(grep -m1 '^version' redalert2/src-tauri/Cargo.toml | cut -d'"' -f2)"
   [ "$TAURI_VERSION" = "$CARGO_VERSION" ] || { echo "::error::version mismatch"; exit 1; }
   ```
3. **`version.ts` → generated.** Replace the literal with a Vite `define`:
   ```ts
   // vite.config.ts
   define: { __APP_VERSION__: JSON.stringify(tauriVersion) }
   // src/version.ts
   export const version: string = __APP_VERSION__;
   ```
   with `tauriVersion` read from `tauri.conf.json` at build time. This keeps
   `version.ts` import-compatible with `Application.ts:13` and `Engine.ts:8`.
   *Until that is in place, `version.ts` must be bumped manually to the same value.*
4. **iOS**: make `build-ios.sh` export `RA2_APP_VERSION` (defaulting to the value
   read from `tauri.conf.json`), reference it as
   `CFBundleShortVersionString: ${RA2_APP_VERSION}` in `project.yml:28`, and have
   `GameViewController.swift:60` read the real value from `Bundle.main` instead of
   hardcoding it.
5. **Android**: keep the CI `-PreleaseVersionName` mechanism; change the
   `build.gradle.kts:23` fallback to `0.1.0-beta.1` (or read the same
   `ra2.version` Gradle property); make the `User-Agent` use `BuildConfig.VERSION_NAME`.

**Note on `Engine.getVersion()`** (`Engine.ts:234-236`):
```ts
return appVersion.split(".").slice(0, 2).join(".");
```
It truncates `0.1.0-beta.1` → `"0.1"` and `0.0.1` → `"0.0"`. That is *probably*
intentional (the in-game client version is a `major.minor` string compared against
the server's `gameVersion`), and it should be kept. But it must be fed a version
that is actually the release version, otherwise the menu shows `0.0` for a
`0.1.0-beta.1` release.

#### Semver caveat for `0.1.0-beta.1`

- **Cargo/Tauri/Gradle**: `0.1.0-beta.1` is valid semver and valid in all three. ✅
- **Android `versionName`**: any string is allowed. ✅
- **iOS `CFBundleShortVersionString`**: Apple accepts a three-part version with a
  suffix for **TestFlight** but **App Store Connect's "Marketing Version" must be a
  plain numeric `x.y.z`**. For an App Store submission, ship `CFBundleShortVersionString`
  = `0.1.0` and carry the `-beta.1` identity in `CFBundleVersion` (`1`) plus the
  release tag/notes. **Decision needed before the first App Store build.**
- **Release tag**: `engine-v0.1.0-beta.1` already matches the CI pattern
  (`release.yml:68` accepts `engine-v${VERSION}`). ✅
- **CI prerelease detection**: `[[ "$VERSION" == *-* ]]` → `true`. ✅ (already correct)

---

## 9. Do not rename — compatibility-target references that must stay

These are correct as they are. Renaming them would either break the import flow,
misdescribe the user's own files, misattribute third-party work, or misrepresent
the game's rules.

### 9.1 Game and expansion names (the games themselves)

| Reference | Location | Why it stays |
| --- | --- | --- |
| `"Red Alert 2"` / `"Yuri's Revenge"` profile display names | `redalert2/src/engine/GameProfile.ts:103,111` | Names the user's **selected content**, shown in Menu → Mods. |
| `"Red Alert 2 + Yuri's Revenge"` / `"Red Alert 2"` required-archive error | `redalert2/src/engine/gameRes/GameRes.ts:663` | Names the **game archives** the user must supply. |
| `"Select your Red Alert 2 / Yuri's Revenge folder"` | `redalert2/src/shell/iosSeed.ts:482` | Native picker title pointing at the user's installation. |
| `"This is not a complete Red Alert 2 / Yuri's Revenge folder. Missing: {}"` | `redalert2/src-tauri/src/lib.rs:560` | Import validation against the user's files. |
| `"This is not a complete ${gameDisplayName()} folder. Missing: …"` | `android/.../MainActivity.kt:81,974` | Same. |
| `"This folder does not contain a complete Red Alert 2 / Yuri's Revenge installation. Missing: "` | `ios/Sources/GameResourceStore.swift:203` | Same. |
| `"Choose your RA2/YR game folder below. …"` | `public/res/locale/en-US.json:13`; `zh-CN.json:13` | Import-flow copy naming the user's folder. |
| `"Point the importer at a Red Alert 2 installation folder or a game-files archive stored on your device."` | `public/res/locale/en-US.json:370` | Same. |
| `"The selected map doesn't appear to be a Red Alert 2 map."` | `public/res/locale/en-US.json:316` | Describes the **map file's** origin. |
| `"所选地图似乎不是红色井界地图。"` | `public/res/locale/zh-CN.json:281` | Same, Chinese. |
| `"This is not a redalert2 LAN multiplayer QR code."` | `redalert2/src/network/lan/LanQrPayload.ts:124` | **Exception — rename.** This is the *app's own* protocol, not the game. See W33. |
| `"This is not a complete Red Alert 2 / Yuri's Revenge folder"` (iOS import) | `ios/Sources/GameResourceStore.swift:203` | Import validation. |
| `"Red Alert 2 and Yuri's Revenge"` as *content descriptions* | `tauri.conf.json:33-34` (after rewrite) | The bundle description explicitly frames them as **"user-provided … content"**. ✅ |

### 9.2 Loading screens and game art

| Reference | Location | Why it stays |
| --- | --- | --- |
| `ra2-loading.png`, `yr-loading.png` | `redalert2/public/res/img/`; loaded in `App.tsx:64-65, 86-87` | Named in the task as compatibility-target references; the art is the **original game's** loading screen shown behind the splash. |
| `ls800yuri.png`, `mpyls.pal`, `bkgd{size}y.shp`, `uibkgdy.pal`, `radary.pal` | `LoadingScreenWrapper.tsx:60,75`; `GameMenuContentArea.ts:43-48`; `GameLoader.ts:382-386` | Retail art-file names; **load-bearing**. |
| `useYuriArt`, `YURI_RADAR_PAL_HASH` | `Hud.ts`, `HudFactory.ts`, `GameLoader.ts`, `GameScreen.ts` | Retail palette/filename selection. |
| `SideType.Yuri = 4`, `SideType.GDI` | `redalert2/src/game/SideType.ts:7` | The **in-game faction**; part of the game's rules. |
| `ra2.mix`, `ra2md.mix`, `language.mix`, `multi.mix`, `langmd.mix`, `multimd.mix` | `GameProfile.ts:104,112`; `GameRes.ts`; `lib.rs:21`; `MainActivity.kt:71-75`; `GameResourceStore.swift:27` | Retail archive filenames; **load-bearing**. |

### 9.3 Mod names, mod descriptions, and the mod registry

| Reference | Location | Why it stays |
| --- | --- | --- |
| `Name=RA2 Vanilla Factions Patch` | `redalert2/public/mods.ini:28` | A third-party mod's published name. |
| `Description=A mature overhaul of RA2, …` | `redalert2/public/mods.ini:19` | Third-party mod description. |
| `Name=Glory of the Republic`, `Name=Scorched Earth` | `redalert2/public/mods.ini:8,18` | Third-party mod names. |
| `"vanilla RA2 mod"` in the unsupported-mod warning | `public/res/locale/en-US.json:279`; `zh-CN.json:247` | Describes the mod's **target game**. |

### 9.4 Third-party project credits and attributions

| Reference | Location | Why it stays |
| --- | --- | --- |
| `"Chrono Divide" is a fan-made recreation of the original "Command & Conquer: Red Alert 2"` | `public/res/creditscd.txt:3` | Attributes the upstream project and the original game. **Required attribution.** |
| `DeeZire's Red Alert 2 and Yuris Revenge INI Editing Guide` | `public/res/creditscd.txt:49` | Cites a third-party document by name. |
| `"Red Alert 2" original credits follow:` | `public/res/creditscd.txt:62` | Transitions into the original game's credits. |
| `Original Project Development → Chronodivide` | `redalert2/src/gui/screen/mainMenu/credits/CreditsScreen.ts:96` | Upstream provenance credit. **Recommended:** keep the name, add an "upstream / original project" qualifier so it is not read as the app's own identity. |
| `"WESTWOOD STUDIOS™ IS AN ELECTRONIC ARTS™ BRAND"` | `public/res/locale/en-US.json:4` | Retail trademark disclaimer for the **game content**. |
| `"© 2000 ELECTRONIC ARTS INC. ALL RIGHTS RESERVED"` | `public/res/locale/en-US.json:3` | Retail CSF copyright for game content. |
| `Chrono Divide game engine` in the mod warning | `public/res/locale/en-US.json:279`; `zh-CN.json:247` | Names the **engine the mod targets** — a compatibility fact. |
| `"Chrono Divide"` in `public/res/creditscd.txt` and `CreditsScreen.ts` | — | Attribution. Not the app's name. |

### 9.5 Internal identifiers that look like branding but are contracts

| Reference | Location | Why it must stay |
| --- | --- | --- |
| `ra2launcher://` URI scheme | `AndroidManifest.xml:36`; `IconSwitchActivity.kt:26` | **External contract** — third-party launchers may invoke it. |
| `ra2app://` URL scheme | `ios/Sources/BundleSchemeHandler.swift:11` | App's registered deep-link scheme. |
| `ra2.webview.state` | `MainActivity.kt:53` | Persisted WebView state key; renaming orphans saved state on upgrade. |
| `ra2-mod-downloads`, `ra2-mod-imports` | `MainActivity.kt:67-68`; `Ra2WebViewClient.kt:27-28`; `lib.rs:15` | Scratch directories; renaming orphans **imported game files**. |
| `RA2` on-disk directory | `ios/Sources/GameResourceStore.swift:41` | Holds the user's imported game; renaming orphans it. |
| `#ra2web-root` DOM id | `index.html:16`; `Application.ts:513-516`; `App.tsx:42-44`; `PointerEvents.ts:229`; `SkirmishScreen.ts:378` | Internal contract across five files. |
| `ra2web.*` localStorage keys | `GeneralOpts.tsx:45,159,161` | Persisted user preferences. |
| `ra2web-root` CSS class | `App.tsx:25` (`ra2-android-shell`) | Internal. |
| `LauncherRA2` / `LauncherYR` alias names | `AndroidManifest.xml:41,55`; `IconSwitchActivity.kt:30-33` | Alias class names resolved reflectively by `ComponentName`. |
| `Theme.RA2` | `styles.xml:3`, `values-v31/styles.xml:3`, `AndroidManifest.xml:16` | *Renameable* (package metadata), but must be done consistently in all three. Listed as A17. |
| `EngineType.RedAlert2` / `EngineType.YurisRevenge` | `Engine.ts:50,51`; `EngineType.ts:5,6` | Internal enum naming the **content engine variant**. Not user-visible; a rename would be a large, risky refactor for no user benefit. **Explicitly out of scope.** |
| `ra2-bink-decoder` crate | `wasm/bink-decoder/Cargo.toml:2` | Internal crate. |
| `@ra2web/pcxfile`, `@ra2web/wavefile` | `redalert2/package.json:57-58` | Upstream npm package names. |
| `redalert2/` directory, `redalert2-web` npm name | repo root; `package.json:2` | Repository/in-package naming. Renaming the **directory** would touch every CI path — high churn, low user benefit. Rename the npm `name` only if desired (W35). |

---

## 10. Suggested execution order

Grouped so each step is independently verifiable and low-blast-radius.

### Status against the concurrent implementation pass

Items **already done** (do not redo): T1, T2, T3, T4, A1, V1, and the icon/loading-screen
matrix in [§6.1](#61-status-after-the-concurrent-implementation-pass).

Items **still open** — verified by re-grepping the working tree after the concurrent edits:

| Still open | Where |
| --- | --- |
| Every `Red-Alert-2-` artifact filename + release title/body + workflow name | `.github/workflows/release.yml` (C1, C2–C12) |
| Web `<title>`, meta keywords, meta description, broken `/vite.svg` favicon | `redalert2/index.html` (W1–W4) |
| `RED ALERT 2 WEB` menu-video fallback | `MenuVideo.tsx:54` (W5) |
| `RA2 Web - Game Resource Storage Browser` heading | `GameResourcesViewer.tsx:68` (W6) |
| `RA2 Web Team` credits | `CreditsScreen.ts:95,97` (W7, W8) |
| `RedAlert2 Web` bot author metadata | `bot.ts:314` (W32) |
| `redalert2 LAN multiplayer QR code` error | `LanQrPayload.ts:124` (W33) |
| Android fatal-recovery notice still says "Red Alert 2 / Yuri's Revenge" | `MainActivity.kt:1393` (A11) |
| iOS fatal-recovery notice still says "Red Alert 2" | `GameViewController.swift:272` (I9) |
| Android `User-Agent` still `RedAlert2Engine-Android/0.1` | `MainActivity.kt:491` (A9) |
| Rust crate/binary still `redalert2-desktop` | `Cargo.toml:2,14`, `main.rs:5`, `Cargo.lock:2462` (T5–T9) + CI binary paths (C16–C18) |
| Android theme resource still `Theme.RA2` | `styles.xml:3`, `values-v31/styles.xml:3`, `AndroidManifest.xml:16` (A17) |
| Android Gradle root project still `RedAlert2EngineAndroid` | `settings.gradle.kts:19` (A12) |
| iOS Xcode project/target/scheme still `RA2` | `ios/project.yml:1,12` + `build-ios.sh:112,116` + `ci.yml:279-280` (I7, I8) |
| iOS bundle id in CI still `io.stillm8.openrtsengine.ci` | `ci.yml:252` (C20) |
| iOS `CFBundleShortVersionString` still `0.1.0`; injected shell version still `'0.1.0'` | `ios/project.yml:28`, `Info.plist:20`, `GameViewController.swift:60` (I3, I5, I11) |
| Android `versionName` fallback still `0.0.1` | `build.gradle.kts:23` (V5) |
| `package.json` version still `0.0.0` | `redalert2/package.json:4` (V11) |
| **`menulogo.png` still the "RED ALERT 2" wordmark** | `redalert2/public/res/menulogo.png` (C29) |

### Phase 1 — Strings only, zero-risk (no identifier or path changes)

1. `redalert2/index.html:5-9` — title, keywords, description, favicon (+ ship a neutral `icon.svg`).
2. `redalert2/src/gui/component/MenuVideo.tsx:54`.
3. `redalert2/src/gui/component/GameResourcesViewer.tsx:68`.
4. `redalert2/src/gui/screen/mainMenu/credits/CreditsScreen.ts:95,97` (+ qualifier on line 96).
5. `redalert2/src/gui/screen/mainMenu/mapSel/MapSelScreen.ts:263` → `"Red Alert 2 Map"`.
6. `redalert2/src/game/ai/thirdpartbot/example/bot.ts:314`.
7. `redalert2/src/network/lan/LanQrPayload.ts:124`.
8. `android/.../MainActivity.kt:1393` — split the fatal-recovery message out of `gameDisplayName()`.
9. `ios/Sources/GameViewController.swift:272`.
10. `android/.../MainActivity.kt:491` — `User-Agent` brand (defer the version part to Phase 3).

### Phase 2 — Release pipeline (the largest user-visible win)

11. `.github/workflows/release.yml:1` — workflow name.
12. `.github/workflows/release.yml:219,221,351,352,488,489,572-574,578-582,612,614,618-627` — every `Red-Alert-2-` → `Open-RTS-Engine-`. **Line 582's `grep -Fq` assertion must change with them, or the release job fails.**
13. `.github/workflows/release.yml:234` — keystore `dname`.
14. `.github/workflows/release.yml:671,677,681` — release body + title.
15. `.github/workflows/ci.yml:252` — `io.stillm8.openrtsengine.ci` → `io.stillm8.rtsengine.ci`.
16. Decide on `.github/workflows/release.yml:23` — keep `ra2-v*` (already neutral `engine-v*` exists) or add `openrts-v*`.
17. Update `docs/ReleaseCI.md:42` and `docs/TauriBeta.md:69-75` to match.

### Phase 3 — Version single source of truth

18. `redalert2/src/version.ts` → `0.1.0-beta.1` (and automate via Vite `define`).
19. `android/app/build.gradle.kts:23` → `0.1.0-beta.1` fallback.
20. `ios/project.yml:28` → `0.1.0-beta.1` (via `$RA2_APP_VERSION`); `ios/Sources/Info.plist:20` → same or removed in favour of XcodeGen.
21. `ios/Sources/GameViewController.swift:60` → read from `Bundle.main`.
22. `redalert2/package.json:4` → `0.1.0-beta.1`.
23. `android/.../MainActivity.kt:491` → `BuildConfig.VERSION_NAME`.
24. Add the CI version-mismatch assertion between `tauri.conf.json` and `Cargo.toml`.

### Phase 4 — Binary / package names (safe today; no published build)

25. `redalert2/src-tauri/Cargo.toml:2,14` → `open-rts-engine-desktop` / `open_rts_engine_desktop_lib`.
26. `redalert2/src-tauri/src/main.rs:5` → follow the lib rename.
27. `redalert2/src-tauri/Cargo.lock:2462` → regenerate with `cargo build`.
28. `.github/workflows/release.yml:333,483,575` → the new binary paths.
29. `android/settings.gradle.kts:19` → `OpenRTSEngineAndroid`.
30. `android/.../styles.xml:3`, `values-v31/styles.xml:3`, `AndroidManifest.xml:16` → `Theme.OpenRTSEngine`.
31. `ios/project.yml:1,12` → `OpenRTSEngine`; then `scripts/build-ios.sh:112,116` and `.github/workflows/ci.yml:279-280`.
32. `ios/Sources/RA2.entitlements` → `ios/Sources/OpenRTSEngine.entitlements` (+ `project.yml:52,55` comments).

### Phase 5 — Artwork (mostly done; highest legal value)

33. ✅ Commission a neutral "Open RTS Engine" mark — **done**: concentric
    command-range rings + chevron, teal on dark, generated by
    `scripts/generate-brand-assets.py`.
34. ✅ Regenerate `redalert2/src-tauri/icons/` (all PNG sizes, `StoreLogo.png`, `Square*Logo.png`).
35. ⚠️ **Regenerate `redalert2/src-tauri/icons/icon.icns` and `icon.ico` from the new
    PNG** (e.g. `bunx tauri icon redalert2/src-tauri/icons/icon.png`). The PNG
    generator does not write `.icns`/`.ico`; if they were not rebuilt they still
    contain the old C&C artwork and will be what Windows and macOS actually display.
36. ✅ Replace `android/.../drawable/app_icon.png` and `app_icon_ra2.png`;
    `app_icon_yr.xml` inherits the new mark.
37. ✅ Replace `ios/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png`.
38. ❌ **Replace `redalert2/public/res/menulogo.png` with a neutral wordmark** — keep
    the filename and the `--res-menu-logo` CSS variable contract
    (`GameRes.ts:743, 828-829, 849`), change only the pixels. This is the last
    remaining piece of franchise artwork in the shipped product.

---

## 11. Verification checklist

After the changes, confirm:

- [ ] `grep -rn "Red Alert 2" redalert2/src-tauri/tauri.conf.json redalert2/index.html android/app/src/main/res/values/strings.xml` returns only compatibility-target lines (bundle descriptions that explicitly say "user-provided … content").
- [ ] `grep -rn "Red-Alert-2-" .github/workflows/release.yml` returns **nothing**.
- [ ] `grep -rn "RED ALERT 2 WEB\|RA2 Web" redalert2/src/` returns **nothing**.
- [ ] `grep -rn "0\.0\.1\|0\.1\.0\"\|\"0\.0\.0\"" redalert2/src/version.ts redalert2/package.json android/app/build.gradle.kts ios/project.yml ios/Sources/Info.plist ios/Sources/GameViewController.swift` returns **nothing** except the deliberate `CFBundleVersion` build number.
- [ ] `grep -rn "RedAlert2Engine-Android" android/` returns **nothing**.
- [ ] `grep -rn "Red Alert 2" redalert2/src/shell/iosSeed.ts redalert2/src/engine/GameProfile.ts redalert2/src/engine/gameRes/GameRes.ts ios/Sources/GameResourceStore.swift redalert2/src-tauri/src/lib.rs` still returns the **compatibility-target** lines — these are intentional and must not be "cleaned up".
- [ ] `bun test` and `bun run typecheck:entry` pass.
- [ ] `cargo build --manifest-path redalert2/src-tauri/Cargo.toml` succeeds and emits `open-rts-engine-desktop`.
- [ ] A Tauri **validation build** (`workflow_dispatch`, `publish_release: false`) produces artifacts named `Open-RTS-Engine-<version>-*` and a release-notes body that names Open RTS Engine.
- [ ] The Android launcher shows **"Open RTS Engine"** under the icon; the YR profile alias still shows "Yuri's Revenge" when that profile is selected.
- [ ] The iOS home screen shows **"Open RTS Engine"**.
- [ ] The desktop window title bar reads **"Open RTS Engine"**.
- [ ] The main menu logo reads **Open RTS Engine**, not "RED ALERT 2" — check
      `redalert2/public/res/menulogo.png` directly; it is the one artwork file that
      was still carrying the old wordmark.
- [ ] `redalert2/src-tauri/icons/icon.icns` and `icon.ico` have been rebuilt from the
      new PNG (open the built macOS `.app` and the Windows `.exe` to confirm).
- [ ] All four platform icons are the new neutral mark (taskbar, Dock, home screen, splash, in-app menu).

---

*Audit performed by static reading of the repository at commit `3f56797` (`main`).*
*All "Current value" entries quote the committed `HEAD` state so that line references
remain stable. Items marked **✅ applied in working tree** were implemented by a
concurrent agent during the audit; see the snapshot note in §0 and the status tables
in §6.1 and §10 for exactly what remains open.*
*This report is the only file this audit created. No source file was modified.*
