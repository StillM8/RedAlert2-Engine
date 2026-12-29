import { expect, test } from 'bun:test';
import { getNativeModImportKinds, importModFromShell } from '@/shell/iosSeed';

function shell(kinds: ('archives'|'directory')[], platform='android') {
    const previousWindow=(globalThis as any).window;
    const calls:string[]=[];
    const win:any={location:{protocol:'https:',hostname:'appassets.androidplatform.net',search:''},__RA2_SHELL__:{platform},Ra2Android:{}};
    for (const kind of kinds) {
        const key=kind==='archives'?'pickModArchives':'pickModDirectory';
        win.Ra2Android[key]=function(this:any){
            expect(this).toBe(win.Ra2Android);
            calls.push(kind);
            win.__RA2_NATIVE_MOD_IMPORT_CALLBACK__?.({success:false}); // dismissed native picker
            return true;
        };
    }
    win.Ra2Android.finishModImport=()=>true;
    (globalThis as any).window=win;
    return {calls,win,dispose(){if(previousWindow===undefined) delete (globalThis as any).window;else (globalThis as any).window=previousWindow;}};
}
test('Android exposes both native capabilities, ZIP first; explicit pickers never cross-route',async()=>{
    const h=shell(['directory','archives']);
    try {
        expect(getNativeModImportKinds()).toEqual(['archives','directory']);
        await expect(importModFromShell(undefined,undefined,'archives')).resolves.toBeUndefined();
        await expect(importModFromShell(undefined,undefined,'directory')).resolves.toBeUndefined();
        expect(h.calls).toEqual(['archives','directory']);
        expect(h.win.__RA2_NATIVE_MOD_IMPORT_CALLBACK__).toBeUndefined();
    }finally{h.dispose();}
});
test('ZIP-only Android cannot silently turn a requested folder into ZIP',async()=>{
    const h=shell(['archives']);
    try {
        expect(getNativeModImportKinds()).toEqual(['archives']);
        await expect(importModFromShell(undefined,undefined,'directory')).rejects.toThrow('Folder selection is unavailable');
        expect(h.calls).toEqual([]);
        await expect(importModFromShell(undefined,undefined,'archives')).resolves.toBeUndefined();
        expect(h.calls).toEqual(['archives']);
    }finally{h.dispose();}
});
test('folder-only Android cannot substitute its folder picker for an explicit ZIP action',async()=>{
    const h=shell(['directory']);
    try {
        expect(getNativeModImportKinds()).toEqual(['directory']);
        await expect(importModFromShell(undefined,undefined,'archives')).rejects.toThrow('ZIP archive selection is unavailable');
        expect(h.calls).toEqual([]);
        await expect(importModFromShell(undefined,undefined,'directory')).resolves.toBeUndefined();
        expect(h.calls).toEqual(['directory']);
    }finally{h.dispose();}
});
test('legacy auto still prefers Android folder; error and success=false clear native callback',async()=>{
    const h=shell(['directory','archives']);
    try {
        await expect(importModFromShell()).resolves.toBeUndefined();
        expect(h.calls).toEqual(['directory']);
        h.win.Ra2Android.pickModArchives=()=>{
            h.win.__RA2_NATIVE_MOD_IMPORT_CALLBACK__({success:false,error:'Document provider denied access'});
            return true;
        };
        await expect(importModFromShell(undefined,undefined,'archives')).rejects.toThrow('Document provider denied access');
        expect(h.win.__RA2_NATIVE_MOD_IMPORT_CALLBACK__).toBeUndefined();
    }finally{h.dispose();}
});
test('desktop has explicit folder and ZIP actions; iOS and browser retain ordinary archive action',()=>{
    const h=shell([], 'ios');
    try {
        expect(getNativeModImportKinds()).toEqual([]);
        delete h.win.__RA2_SHELL__;
        expect(getNativeModImportKinds()).toEqual([]);
        h.win.location.protocol='tauri:';
        expect(getNativeModImportKinds()).toEqual(['archives','directory']);
    }finally{h.dispose();}
});
