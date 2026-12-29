import React from 'react';
import classNames from 'classnames';
import { HtmlReactElement } from '../HtmlReactElement';
import { Dialog, type DialogProps } from './Dialog';
import { GameResForm, type GameResFormProps } from './GameResForm';
import { FileSystemUtil } from '../../engine/gameRes/FileSystemUtil';
import { persistContentSelection } from '../../content/ContentRegistry';
import { canPickGameDirectoryFromShell, getPlatformContentProvider, pickGameDirectoryFromShell } from '../../shell/nativeShell';
import type { NativeGameResourceProgress } from '../../shell/nativeShell';
import type { ContentImportSource } from '../../content/PlatformContentProvider';
import type { Strings } from '../../data/Strings';
interface FsAccessLibraryShim {
    polyfillDataTransferItem: () => Promise<void>;
    showDirectoryPicker: (options?: any) => Promise<FileSystemDirectoryHandle>;
}

function nativeGameImportProgressText(strings: Strings, progress: NativeGameResourceProgress): string {
    if (progress.phase === 'scanning') {
        return strings.get('ts:gameres_import_scanning');
    }
    const copiedMiB = progress.copiedBytes / 1048576;
    if (progress.totalBytes > 0) {
        return strings.get(
            'ts:gameres_import_progress',
            copiedMiB,
            progress.totalBytes / 1048576,
            progress.copiedFiles,
            progress.totalFiles,
        );
    }
    return strings.get('ts:gameres_import_progress_unknown', copiedMiB, progress.copiedFiles);
}

function createNativeGameImportOverlay(parent: HTMLElement): { setText: (text: string) => void; remove: () => void } {
    const element = document.createElement('div');
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    element.style.cssText =
        'position:fixed;inset:0;background:rgba(0,0,0,.88);color:#fff;display:flex;' +
        'align-items:center;justify-content:center;z-index:99999;padding:24px;' +
        'font:16px sans-serif;text-align:center;';
    parent.appendChild(element);
    return {
        setText: (text) => { element.textContent = text; },
        remove: () => element.remove(),
    };
}
export type GameResSourceSelection = FileSystemDirectoryHandle | FileSystemFileHandle | ContentImportSource | URL | undefined;
export class GameResBoxApi {
    private strings: Strings;
    private rootEl: HTMLElement;
    private fsAccessLib: FsAccessLibraryShim;
    constructor(strings: Strings, rootEl: HTMLElement, fsAccessLib: FsAccessLibraryShim) {
        this.strings = strings;
        this.rootEl = rootEl;
        this.fsAccessLib = fsAccessLib;
    }
    async promptForGameRes(defaultArchiveUrl?: string, closable?: boolean): Promise<GameResSourceSelection> {
        console.log('[GameResBoxApi] promptForGameRes called with:', { defaultArchiveUrl, closable });
        await this.fsAccessLib.polyfillDataTransferItem();
        return new Promise<GameResSourceSelection>((resolve) => {
            // This is a file chooser, not a game surface. A native modal stays in
            // unscaled viewport coordinates even when its game-root ancestor
            // is resized, rotated, or transformed for emulated resolution.
            const modal = document.createElement('dialog');
            modal.className = 'game-res-viewport';
            modal.setAttribute('aria-label', this.strings.get('ts:gameres_locate_title'));
            modal.addEventListener('cancel', (event) => event.preventDefault());
            let dialogElement: HtmlReactElement<DialogProps> | undefined;
            const handleResolve = (selection: GameResSourceSelection) => {
                console.log('[GameResBoxApi] Resolving with selection:', selection);
                cleanup();
                resolve(selection);
            };
            const dialogProps: DialogProps = {
                className: classNames("game-res-box"),
                buttons: [] as any[],
                children: React.createElement(GameResForm, {
                    defaultArchiveUrl: defaultArchiveUrl,
                    closable: closable,
                    strings: this.strings,
                    onDrop: async (dataTransfer: DataTransfer) => {
                        console.log('[GameResBoxApi] onDrop called');
                        if (dataTransfer.items && dataTransfer.items.length > 0) {
                            try {
                                const handle = await (dataTransfer.items[0] as any).getAsFileSystemHandle();
                                if (!handle)
                                    return;
                                handleResolve(handle as FileSystemDirectoryHandle | FileSystemFileHandle);
                            }
                            catch (e) {
                                console.error("Error getting handle from drop:", e);
                            }
                        }
                    },
                    onBrowseFolder: async () => {
                        console.log('[GameResBoxApi] onBrowseFolder called');
                        if (canPickGameDirectoryFromShell()) {
                            let importOverlay: ReturnType<typeof createNativeGameImportOverlay> | undefined;
                            try {
                                const imported = await pickGameDirectoryFromShell((progress) => {
                                    importOverlay ??= createNativeGameImportOverlay(modal);
                                    importOverlay.setText(nativeGameImportProgressText(this.strings, progress));
                                });
                                if (imported) {
                                    // The native importer has committed the
                                    // files and the shell will expose them to
                                    // the next boot.  Do not resolve the game
                                    // resource prompt with `undefined`: that
                                    // makes GameRes briefly interpret the
                                    // successful import as a CDN selection and
                                    // issue a spurious archive request before
                                    // the reload takes over.
                                    // Clear the previous route so that the new
                                    // installation's RA2/YR/MO profile can be
                                    // detected from its imported files.
                                    persistContentSelection(undefined);
                                    window.location.reload();
                                }
                            }
                            catch (e) {
                                console.error("Error importing native game folder:", e);
                                alert((e as Error).message || "Could not import the selected game folder.");
                            }
                            finally {
                                importOverlay?.remove();
                            }
                            return;
                        }
                        const platformProvider = getPlatformContentProvider();
                        if (platformProvider?.pickGameDirectory) {
                            try {
                                const imported = await platformProvider.pickGameDirectory();
                                if (imported) {
                                    handleResolve(imported);
                                }
                            }
                            catch (e) {
                                console.error("Error importing game folder through the platform provider:", e);
                                alert((e as Error).message || "Could not import the selected game folder.");
                            }
                            return;
                        }
                        try {
                            const handle = await this.fsAccessLib.showDirectoryPicker({ _preferPolyfill: true });
                            if (handle) handleResolve(handle);
                        }
                        catch (e) {
                            console.error("Error browsing folder:", e);
                        }
                    },
                    onBrowseArchive: async () => {
                        console.log('[GameResBoxApi] onBrowseArchive called');
                        try {
                            const handle = await FileSystemUtil.showArchivePicker(this.fsAccessLib as any);
                            // An OS picker cancellation is not the explicit
                            // Close/optional-CDN action. Keep the draft intact.
                            if (handle) handleResolve(handle);
                        }
                        catch (e) {
                            console.error("Error browsing archive:", e);
                        }
                    },
                    onDownloadArchive: async (url: URL) => {
                        console.log('[GameResBoxApi] onDownloadArchive called with:', url);
                        handleResolve(url);
                    },
                    onClose: () => {
                        console.log('[GameResBoxApi] onClose called');
                        handleResolve(undefined);
                    },
                } as GameResFormProps),
                viewport: { x: 0, y: 0, width: '100%', height: '100%' },
                zIndex: 101,
            };
            console.log('[GameResBoxApi] Creating dialog element with props:', dialogProps);
            dialogElement = HtmlReactElement.factory(Dialog, dialogProps);
            const cleanup = () => {
                console.log('[GameResBoxApi] Cleanup called');
                if (dialogElement) {
                    dialogElement.unrender();
                    dialogElement = undefined;
                }
                if (modal.open) modal.close();
                modal.remove();
            };
            if (dialogElement) {
                console.log('[GameResBoxApi] Rendering dialog element');
                dialogElement.setSize('100%', '100%');
                dialogElement.render();
                const elementToAppend = dialogElement.getElement();
                if (elementToAppend) {
                    console.log('[GameResBoxApi] Appending dialog element to root:', elementToAppend);
                    modal.appendChild(elementToAppend);
                    this.rootEl.appendChild(modal);
                    modal.showModal();
                }
                else {
                    console.error("GameResBoxApi: Dialog element not created for appending.");
                    handleResolve(undefined);
                }
            }
            else {
                console.error("GameResBoxApi: Dialog could not be created.");
                handleResolve(undefined);
            }
        });
    }
}
