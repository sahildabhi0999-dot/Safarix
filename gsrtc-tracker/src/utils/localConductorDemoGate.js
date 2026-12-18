// Vite passes `serve` only for the development server. Every bundle build,
// including a build with a custom mode name, disables browser-only demo login.
export function isLocalConductorDemoBuild({ command, mode }) {
  return command === "serve" && mode === "development";
}
