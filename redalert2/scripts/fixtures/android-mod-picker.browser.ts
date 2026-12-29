import '@/setupThreeGlobal';
import { ModSelScreen } from '@/gui/screen/mainMenu/modSel/ModSelScreen';
import { ModManager } from '@/gui/screen/mainMenu/modSel/ModManager';
import { RealFileSystemDir } from '@/data/vfs/RealFileSystemDir';
import { renderJsx } from '@/gui/jsx/jsx';
import { Strings } from '@/data/Strings';

export async function mount() {
    const locale=await (await fetch('/res/locale/en-US.json')).json();
    const strings=new Strings(locale);
    const root=await navigator.storage.getDirectory();
    const directory=new RealFileSystemDir(await root.getDirectoryHandle('mods',{create:true}));
    const manager=new ModManager(window.location,directory,{loadText:async()=> '[General]\n'} as any);
    const noop=()=>{};
    const messages={
        show(){document.body.dataset.busy='true';},
        destroy(){delete document.body.dataset.busy;},
        updateText(text:string){document.body.dataset.progress=text;},
        confirm:async()=>true,alert:async()=>{},
    };
    const errors={handle(error:unknown,message:string){document.body.dataset.error=String(error);document.body.dataset.errorText=message;}};
    const screen=new ModSelScreen({goToScreen:noop},strings,{render:(el:any)=>renderJsx(el,{})} as any,
        errors,messages,manager,'',undefined,{} as any,{} as any,{captureException:console.error} as any);
    screen.setController({
        toggleMainVideo:noop,showSidebarButtons:noop,hideSidebarButtons:async()=>{},
        setMainComponent(uiObject:any) {
            const element=uiObject.getHtmlContainer();
            element.setSize(632,570);element.render();
            document.querySelector('main')!.replaceChildren(element.getElement());
        },
        setSidebarButtons(buttons:{label:string;disabled?:boolean;onClick:()=>Promise<void>}[]) {
            document.querySelector('nav')!.replaceChildren(...buttons.map(({label,disabled,onClick})=>{
                const button=document.createElement('button');button.textContent=label;button.disabled=!!disabled;
                button.onclick=async()=>{
                    delete document.body.dataset.error;delete document.body.dataset.errorText;delete document.body.dataset.done;
                    try{await onClick();}catch(error){document.body.dataset.error=String(error);}
                    document.body.dataset.done='true';
                };
                return button;
            }));
        },
    } as any);
    await screen.onEnter();
    document.body.dataset.ready='true';
}
