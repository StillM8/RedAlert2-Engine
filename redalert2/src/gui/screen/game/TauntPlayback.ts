import { ChannelType } from '@/engine/sound/ChannelType';
import { pad } from '@/util/string';
export class TauntPlayback {
    private static readonly COUNTRY_CODES = new Map([
        ['Americans', 'am'],
        ['French', 'fr'],
        ['Germans', 'ge'],
        ['British', 'br'],
        ['Russians', 'ru'],
        ['Confederation', 'cu'],
        ['Africans', 'li'],
        ['Arabs', 'ir'],
        ['Alliance', 'ko'],
    ]);
    constructor(private audioSystem: any, private taunts: any) { }
    async playTaunt(player: any, tauntNumber: number): Promise<void> {
        const fileName = this.getTauntFileName(player.country.name, tauntNumber, player.country?.aresFiles?.taunt);
        const tauntFile = await this.taunts.get(fileName);
        if (tauntFile) {
            this.audioSystem.playWavFile(tauntFile, ChannelType.Voice);
        }
        else {
            console.warn(`Taunt file "${fileName}" not found.`);
        }
    }
    /**
     * The taunt file name for a country.
     *
     * Antares `File.Taunt` names the pattern for the country; the pattern
     * carries a printf-style placeholder (`%d`, `%02d`, `%02i`) for the
     * taunt number. The taunts live in a dedicated resource directory, so
     * only the file name part of the pattern is used. Without the key the
     * retail country code is used.
     */
    private getTauntFileName(countryName: string, tauntNumber: number, pattern?: string): string {
        const authored = pattern?.trim();
        if (authored) {
            const fileName = authored
                .replace(/^.*[\\/]/, "")
                .replace(/%0?(\d*)[di]/g, (_match, digits: string) => {
                    const width = digits ? Number(digits) : 2;
                    return String(tauntNumber).padStart(width, "0");
                })
                .replace(/%s/g, countryName);
            if (fileName !== authored) {
                return fileName;
            }
        }
        const countryCode = TauntPlayback.COUNTRY_CODES.get(countryName);
        return `tau${countryCode}${pad(tauntNumber, '00')}.wav`;
    }
}
