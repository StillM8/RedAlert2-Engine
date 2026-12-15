import { ARES_IMPLEMENTATION_CAPABILITIES } from "../src/extensions/ares/AresFeatureCatalog";
for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
  const notes = f.notes ?? "";
  const open = notes.split(/(?<=\.)\s+/).filter((s) => /presentation|render|anim|sound|cameo|visual/i.test(s) && /remain|open|unverified|not |lack/i.test(s));
  if (open.length) console.log(`${f.id}: ${open.join(" ").slice(0, 150)}`);
}
