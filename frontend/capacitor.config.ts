import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.atreyakamat.labvault",
  appName: "LabVault",
  webDir: "dist",
  plugins: {
    // Updates come from this repo's releases only; nothing is reported anywhere.
    CapacitorUpdater: { autoUpdate: false, statsUrl: "" },
  },
};

export default config;
