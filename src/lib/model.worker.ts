// Builds the model off the main thread so the skeleton stays smooth during the ~1s computation.
import { buildModel } from "./model";
import type { FredFile, FrenchFile, YahooFile } from "./types";

self.onmessage = (ev: MessageEvent<{ yahoo: YahooFile; french: FrenchFile | null; fred: FredFile | null }>) => {
  try {
    const { yahoo, french, fred } = ev.data;
    self.postMessage({ ok: true, model: buildModel(yahoo, french, fred) });
  } catch (e) {
    self.postMessage({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
};
