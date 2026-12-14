import { ARES_IMPLEMENTATION_CAPABILITIES } from "../src/extensions/ares/AresFeatureCatalog";
const axes = ["parserStatus","normalizedModelStatus","runtimeStatus","aiStatus","presentationStatus","saveLoadStatus","multiplayerStatus"] as const;
for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
  const gaps = axes.filter((a) => f[a] !== "complete").map((a) => `${a.replace("Status","")}=${f[a]}`);
  if (gaps.length) console.log(`${f.id}\n  ${gaps.join(" ")}\n  ${f.notes}\n`);
}
