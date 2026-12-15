import { ARES_IMPLEMENTATION_CAPABILITIES } from "../src/extensions/ares/AresFeatureCatalog";
// Which capabilities still name multiplayer or network certification as open?
for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
  const notes = f.notes ?? "";
  const open = notes.split(/(?<=\.)\s+/).filter((s) => /multiplayer|network|live multiplayer|certification/i.test(s) && /remain|open|unverified/i.test(s));
  if (open.length) console.log(`${f.id}: ${open.join(" ").slice(0, 130)}`);
}
