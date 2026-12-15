import { ARES_IMPLEMENTATION_CAPABILITIES } from "../src/extensions/ares/AresFeatureCatalog";
type Status = "missing" | "partial" | "complete";
const axes = ["parserStatus","normalizedModelStatus","runtimeStatus","aiStatus","presentationStatus","saveLoadStatus","multiplayerStatus"] as const;
const counts: Record<string, Record<Status, number>> = {};
for (const axis of axes) counts[axis] = { missing: 0, partial: 0, complete: 0 };
for (const f of ARES_IMPLEMENTATION_CAPABILITIES) {
  for (const axis of axes) counts[axis][f[axis] as Status]++;
}
const total = ARES_IMPLEMENTATION_CAPABILITIES.length;
console.log(`capabilities: ${total}`);
for (const axis of axes) {
  const c = counts[axis];
  const done = c.complete + c.partial * 0.5;
  console.log(`  ${axis.replace("Status","").padEnd(16)} complete=${String(c.complete).padStart(3)} partial=${String(c.partial).padStart(3)} missing=${String(c.missing).padStart(3)}  (${((done/total)*100).toFixed(0)}%)`);
}
