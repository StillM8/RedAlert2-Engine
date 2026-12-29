import { IniSection } from './IniSection';
export class IniParser {
    private readonly lineRegex = /^\s*\[([^\]]+)\]\s*$|^\s*([^;=#][^=]*?)\s*(?:=\s*(.*)?)?\s*$/;
    private readonly commentRegex = /^\s*[;#]/;
    private readonly arrayKeyRegex = /^(.*)\[\]$/;
    public parse(iniString: string): Record<string, IniSection> {
        return this.parseLines(iniString.split(/[\r\n]+/g));
    }
    /** Read only requested sections using the same grammar and repeat-section
     * semantics as a full INI. Iterate line by line so discovery does not
     * retain an array of large, unrelated map packs or allocate their entries. */
    public parseSelectedSections(iniString: string, sectionNames: readonly string[]): Record<string, IniSection> {
        const selected = new Set(sectionNames.map(name => name.toLocaleLowerCase("en-US")));
        return this.parseLines(this.iterateLines(iniString), selected);
    }
    private *iterateLines(iniString: string): IterableIterator<string> {
        const pattern = /[^\r\n]+/g;
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(iniString)) !== null) {
            yield match[0];
        }
    }
    private parseLines(lines: Iterable<string>, selected?: ReadonlySet<string>): Record<string, IniSection> {
        // Literal INI section IDs belong to the data namespace, not
        // Object.prototype (constructor, __proto__, etc.).
        const sections: Record<string, IniSection> = Object.create(null);
        let currentSectionName: string = "__ROOT__";
        let currentSectionObj: IniSection | undefined;
        if (!selected || selected.has(currentSectionName.toLocaleLowerCase("en-US"))) {
            currentSectionObj = sections[currentSectionName] = new IniSection(currentSectionName);
        }
        for (const line of lines) {
            // A non-header in an unselected section cannot affect requested
            // sections. Avoid parsing or trimming large packed-data values.
            if (selected && !currentSectionObj && !/^\s*\[/.test(line)) {
                continue;
            }
            const trimmedLine = line.trim();
            if (!trimmedLine || this.commentRegex.test(trimmedLine)) {
                continue;
            }
            let processedLine = trimmedLine;
            if (processedLine.startsWith('[')) {
                processedLine = processedLine.replace(/]\s*(\/\/|;|#).*$/, ']');
            }
            const match = processedLine.match(this.lineRegex);
            if (match) {
                if (match[1] !== undefined) {
                    // Ares reserves the literal [#include] section. The
                    // generic value/comment stripper treats '#' as an inline
                    // comment marker, so preserve this section name before
                    // applying normal INI cleanup.
                    const rawSectionName = match[1].trim();
                    currentSectionName = rawSectionName.toLocaleLowerCase("en-US") === "#include"
                        ? "#include"
                        : this.stripQuotesAndComments(rawSectionName);
                    if (selected && !selected.has(currentSectionName.toLocaleLowerCase("en-US"))) {
                        currentSectionObj = undefined;
                        continue;
                    }
                    if (!sections[currentSectionName]) {
                        sections[currentSectionName] = new IniSection(currentSectionName);
                    }
                    currentSectionObj = sections[currentSectionName];
                }
                else if (match[2] !== undefined && currentSectionObj) {
                    let key = this.stripQuotesAndComments(match[2]);
                    let value = match[3] !== undefined ? this.stripQuotesAndComments(match[3]) : "";
                    const arrayKeyMatch = key.match(this.arrayKeyRegex);
                    if (arrayKeyMatch) {
                        key = arrayKeyMatch[1];
                        const existingEntry = currentSectionObj.get(key);
                        if (Array.isArray(existingEntry)) {
                            existingEntry.push(value);
                        }
                        else if (existingEntry !== undefined) {
                            currentSectionObj.set(key, [existingEntry, value]);
                        }
                        else {
                            currentSectionObj.set(key, [value]);
                        }
                    }
                    else {
                        currentSectionObj.set(key, value);
                    }
                }
            }
            else {
            }
        }
        return sections;
    }
    private stripQuotesAndComments(str: string): string {
        let currentStr = str.trim();
        if ((currentStr.startsWith('"') && currentStr.endsWith('"')) ||
            (currentStr.startsWith('\'') && currentStr.endsWith('\''))) {
            currentStr = currentStr.substring(1, currentStr.length - 1);
        }
        const commentMatch = currentStr.match(/^([^;#]*)(?:[;#]|$)/);
        if (commentMatch && commentMatch[1] !== undefined) {
            currentStr = commentMatch[1].trim();
        }
        return currentStr;
    }
}
