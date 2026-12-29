import { expect, test } from 'bun:test';
import { MapFile } from '@/data/MapFile';
import { MapSupport } from '@/engine/MapSupport';

const strings = { get: (key: string, ...args: unknown[]) => [key, ...args].join(':') } as any;
const authored = { NewINIFormat: '4', Player: 'Fixture', OneTimeOnly: 'yes', NextScenario: 'Next' };
function mapWith(flag?: string) {
    const map = new MapFile({ Basic: { ...authored, ...(flag ? { MultiplayerOnly: flag } : {}) },
        Houses: { 0: 'Fixture' }, Fixture: { Country: 'Fixture', PlayerControl: 'yes' }, Waypoints: { 0: '12013' } });
    map.startingLocations = map.readStartingLocations(map.waypoints);
    return map;
}
test('explicit multiplayer-only metadata takes precedence over editor campaign defaults', () => {
    for (const value of ['1', 'yes', 'TRUE']) {
        const map = mapWith(value);
        expect(map.isCampaign).toBe(false);
        expect(map.player).toBe('Fixture'); // Keep authored house metadata, do not erase it.
        expect(map.getWaypointLocation(0)).toEqual({ x: 13, y: 12 });
        // A genuine one-start skirmish must still be rejected, but as one
        // start, not as a campaign missing a HomeCell with zero players.
        expect(MapSupport.check(map, strings)).toBe('TXT_SCENARIO_TOO_SMALL:1');
    }
});
test('unmarked campaigns and explicit campaign sessions still require a valid campaign home', () => {
    for (const value of ['no', undefined]) {
        const map = mapWith(value);
        expect(map.isCampaign).toBe(true);
        expect(MapSupport.check(map, strings)).toBe('TXT_SCENARIO_TOO_SMALL:0');
    }
    expect(MapSupport.check(mapWith('yes'), strings, { isCampaign: true })).toBe('TXT_SCENARIO_TOO_SMALL:0');
});

test('starting-position slots have dense preview order but only unique native waypoint IDs 0..7',()=>{
    const map = new MapFile({ Basic:{MultiplayerOnly:'yes'},
        Waypoints:{'-1':'20020','5':'23029','0':'19019','2':'26026','99':'21021'} });
    expect(map.readStartingLocations(map.waypoints)).toEqual([{x:19,y:19},{x:26,y:26},{x:29,y:23}]);
});
