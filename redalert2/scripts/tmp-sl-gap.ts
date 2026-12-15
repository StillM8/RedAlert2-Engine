import { ARES_IMPLEMENTATION_CAPABILITIES } from "../src/extensions/ares/AresFeatureCatalog";
for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
  if (f.saveLoadStatus === "missing") {
    console.log(`${f.id}`);
    console.log(`  ${(f.notes ?? "").slice(0, 320)}`);
  }
}
