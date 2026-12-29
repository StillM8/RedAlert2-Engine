import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WolGameReportResult } from "@/network/WolGameReport";
import { ScoreTable } from "@/gui/screen/mainMenu/score/ScoreTable";

describe("ScoreTable", () => {
    test("renders the RA2/YR-style table from the retained game state", () => {
        const player = {
            name: "Player",
            isObserver: false,
            isAi: false,
            defeated: false,
            score: 125,
            country: { name: "Americans" },
            color: { asHexString: () => "#ffffff" },
            getUnitsKilled: () => 3,
            getUnitsLost: () => 1,
        };
        const game = {
            getNonNeutralPlayers: () => [player],
            currentTime: 90_000,
            speed: { value: 1 },
            gameOpts: { mapTitle: "Test Map" },
            stalemateDetectTrait: undefined,
            alliances: { getAllies: () => [] },
        };

        const element: any = ScoreTable({
            game,
            singlePlayer: true,
            tournament: false,
            localPlayer: player,
            strings: { get: (key: string) => key },
        });

        expect(element.type).toBe("div");
        expect(element.props.children[1].type).toBe("div");
    });
});


function displayedResult(options: {
    defeated?: boolean; observer?: boolean; draw?: boolean; aborted?: boolean;
    singlePlayer?: boolean; campaignVictory?: boolean; reported?: WolGameReportResult;
} = {}) {
    const player = {name:"Human",country:{name:"Test"},score:10,unitsKilled:2,unitsLost:1,
        isObserver:!!options.observer, defeated:!!options.defeated, isAi:false, color:"#fff"};
    const game = {getNonNeutralPlayers:()=>[player],currentTime:30_000,speed:{value:1},
        gameOpts:{mapTitle:"Authored Map"}, alliances:{getAllies:()=>[]},
        stalemateDetectTrait:{isStale:()=>!!options.draw,getCountdownTicks:()=>0}};
    const strings: Record<string,string> = {
        "gui:gameresultvictory":"Victory!", "gui:gameresultdefeat":"Defeat!",
        "gui:gameresultdraw":"Draw!", "gui:gameresultaborted":"Match abandoned",
    };
    const props = {game,singlePlayer:options.singlePlayer??true,localPlayer:player,tournament:false,
        aborted:options.aborted,campaignVictory:options.campaignVictory,
        gameReport:options.reported===undefined?undefined:{players:[{name:player.name,resultType:options.reported}]},
        strings:{get:(k:string)=>strings[k]??k}};
    return renderToStaticMarkup(React.createElement(ScoreTable,props));
}
describe("visible score result",()=>{
    test("a genuine single-player win (enum 0) displays its actual text instead of a bare zero",()=>{
        expect(displayedResult()).toContain('class="game-result">Victory!</div>');
    });
    test("voluntarily quitting a live local match is not a victory or defeat",()=>{
        const markup=displayedResult({aborted:true});
        expect(markup).toContain('class="game-result">Match abandoned</div>');
        expect(markup).not.toContain("Victory!");
        expect(markup).not.toContain("Defeat!");
        expect(markup).toContain("Authored Map");
    });
    test("a scripted mission loss can occur while the human player remains alive",()=>{
        expect(displayedResult({campaignVictory:false})).toContain('class="game-result">Defeat!</div>');
    });
    test("ordinary defeat, draw, observer and server-authoritative multiplayer results stay distinct",()=>{
        expect(displayedResult({defeated:true})).toContain('class="game-result">Defeat!</div>');
        expect(displayedResult({draw:true})).toContain('class="game-result">Draw!</div>');
        expect(displayedResult({observer:true})).not.toContain('class="game-result"');
        expect(displayedResult({singlePlayer:false,reported:WolGameReportResult.Win,defeated:true})).toContain('class="game-result">Victory!</div>');
    });
});
