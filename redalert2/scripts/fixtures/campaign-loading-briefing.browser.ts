import "@/setupThreeGlobal";
import { Engine } from "@/engine/Engine";
import { SideType } from "@/game/SideType";
import { GameLoader } from "@/gui/screen/game/GameLoader";
import { SpLoadingScreenApi } from "@/gui/screen/game/loadingScreen/SpLoadingScreenApi";
import { ReplayLoadingScreenApi } from "@/gui/screen/game/loadingScreen/ReplayLoadingScreenApi";
import { JsxRenderer } from "@/gui/jsx/JsxRenderer";
import { UiScene } from "@/gui/UiScene";
import { briefingCases, fallbackBrief, fixturePlayer, prepareBriefingFixture } from "@/test/helpers/CampaignLoadingBriefingFixture";

(window as any).runCampaignLoadingBriefing=async(index:number)=>{
    const c=briefingCases[index], {opts,mapFile,vfs,singlePlayer}=prepareBriefingFixture(c);
    const originalVfs=Engine.vfs,prepare=Engine.prepareMatchContent;
    Engine.vfs=vfs;Engine.prepareMatchContent=async()=>{};
    const viewport={x:0,y:0,width:800,height:600};
    const scene=UiScene.factory(viewport);
    const renderer=new JsxRenderer(new Map(),new Map(),scene.getCamera());
    const country={name:"FixtureCountry",uiName:"Fixture:Country",side:SideType.GDI,
        loadScreenTextBrief:"Fixture:CountryBrief",loadScreenTextSpecialName:"Fixture:Special"};
    const rgb={asHexString:()=>"#ffffff"};
    const rules={getMultiplayerColors:()=>new Map([[0,rgb]]),getMultiplayerCountries:()=>[country],colors:new Map([["AlliedLoad",rgb]])};
    const labels:Record<string,string>={"Fixture:CountryBrief":fallbackBrief,"Fixture:Special":"Fixture special unit","Fixture:Country":"Fixture country","GUI:LoadingEx":"Loading..."};
    const strings={get:(key:string)=>labels[key]??key};
    // No original artwork: the fixture country has no image. Replay's
    // observer background is served an independent tiny fixture SVG.
    const config={isCdn:()=>true,getCdnBaseUrl:()=>location.origin+"/"};
    const api=c.name==="replay"?new ReplayLoadingScreenApi(rules,strings,scene,renderer,config):
        new SpLoadingScreenApi(rules,strings,scene,renderer,config);
    const root=document.createElement("div");root.id="ra2web-root";document.body.replaceChildren(root);
    scene.create3DObject();
    const html=scene.getHtmlContainer()!;html.render();root.append(html.getElement()!);
    // Use the actual public GameLoader.load, real parsed map and effective
    // mission/CSF VFS, actual loading API, JSX wrapper and React DOM. Only
    // deferred unrelated asset mounting, roster RNG setup and heavy actual
    // game construction are stubbed so this loading-screen fixture is legal
    // and does not confuse UI coverage for installed gameplay qualification.
    let entered=0,disposed=0;
    const loader=Object.assign(Object.create(GameLoader.prototype),{
        resolveLoadingPlayerInfos:()=>opts.humanPlayers,
        doLoad:async()=>{entered++;return "ready";},
        workerHostApi:{warmUpPool(){},dispose(){disposed++;}},
    }) as GameLoader;
    const until=async(predicate:()=>boolean)=>{for(let i=0;i<60&&!predicate();i++)await new Promise(r=>setTimeout(r,16));if(!predicate())throw Error("UI did not render");};
    const snap=()=>{
        const brief=root.querySelector<HTMLElement>(".briefing-text"),loading=root.querySelector(".loading-text")!,progress=root.querySelector("progress")!;
        return {brief:brief?.textContent??null,mission:brief?.classList.contains("mission-briefing-text")??false,
            special:root.querySelector(".special-unit-name")?.textContent??null,
            progress:progress?.value??null,map:root.querySelector(".map-name")?.textContent??null,
            heading:root.querySelector(".country-name")?.textContent??null,loading:loading?.textContent??null,
            escaped:!brief?.querySelector("checkpoint"),whiteSpace:brief?getComputedStyle(brief).whiteSpace:null,
            avoidsProgress:!brief||brief.getBoundingClientRect().bottom<=loading.getBoundingClientRect().top,
            scrollable:!!brief&&brief.scrollHeight>brief.clientHeight&&getComputedStyle(brief).overflow==="auto"};
    };
    try{
        const before=JSON.stringify(opts);
        const result=await loader.load("fixture",0,opts,mapFile,c.name==="replay"?undefined as any:fixturePlayer.name,singlePlayer,api);
        await until(()=>!!root.querySelector(".loading-screen"));
        const first=snap();
        api.onLoadProgress(53);await until(()=>root.querySelector("progress")?.value===53);
        const updated=snap();
        api.dispose();await until(()=>!root.querySelector(".loading-screen"));
        return {name:c.name,result,entered,disposed,unchanged:JSON.stringify(opts)===before,first,updated,removed:!root.querySelector(".loading-screen")};
    }finally{
        api.dispose();scene.destroy();Engine.vfs=originalVfs;Engine.prepareMatchContent=prepare;
        root.remove();
    }
};
