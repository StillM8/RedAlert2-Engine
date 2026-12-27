// Object and cell attachments reference the INI key, never the display name.
// Keep the authored object (including ID spelling) for save/hash compatibility.
export function indexTagsById<T extends { id: string }>(tags: Iterable<T>) {
    const byId = new Map<string, T>();
    for (const tag of tags) {
        const key = tag.id.toLocaleLowerCase("en-US");
        if (!byId.has(key)) byId.set(key, tag);
    }
    return (reference: string): T | undefined => byId.get(reference.toLocaleLowerCase("en-US"));
}
