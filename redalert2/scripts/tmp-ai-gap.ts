import { ARES_IMPLEMENTATION_CAPABILITIES } from "../src/extensions/ares/AresFeatureCatalog";
for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
  if (f.aiStatus !== "complete" && f.aiStatus !== "partial") {
    console.log(`${f.id}: ${f.aiStatus}`);
    console.log(`  ${f.notes}`);
  }
}
