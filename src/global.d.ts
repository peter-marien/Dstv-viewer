import type { DstvApi } from "../electron/api.ts";

declare global {
  interface Window {
    /** Present only when running inside the Electron shell. */
    dstv?: DstvApi;
  }
}
