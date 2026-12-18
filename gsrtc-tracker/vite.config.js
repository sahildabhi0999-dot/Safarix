import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { isLocalConductorDemoBuild } from "./src/utils/localConductorDemoGate.js";

export default defineConfig(({ command, mode }) => ({
  envDir: process.env.SAFARIX_SAFE_ENV_DIR || process.cwd(),
  plugins: [react()],
  define: {
    __LOCAL_CONDUCTOR_DEMO_ENABLED__: JSON.stringify(isLocalConductorDemoBuild({ command, mode })),
  },
  server: {
    port: 5173,
    open: true,
  },
}));
