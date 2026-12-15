import { ARES_IMPLEMENTATION_CAPABILITIES } from "../src/extensions/ares/AresFeatureCatalog";
for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
  if (f.runtimeStatus !== "complete") {
    const notes = (f.notes ?? "");
    // The part that says what is still open.
    const open = notes.split(/(?<=\.)\s+/).filter((s) => /remain|open|not |unsupported|lack|missing|unverified/i.test(s));
    console.log(`${f.id}: ${open.length ? open.join(" ").slice(0, 170) : "(no open sentence)"}`);
  }
}
