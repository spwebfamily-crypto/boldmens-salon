// Build-time switches. Vite bakes VITE_* variables into the bundle, so changing one means rebuilding
// and uploading the site again (see "Turning the store on" in the README).

// Whether visitors can see products and buy. Off unless VITE_STORE_ENABLED is "true", so a build made
// without the variable (a fresh production build, say) never shows a store that is not configured yet.
export function isStoreEnabled(env = import.meta.env) {
  return String(env.VITE_STORE_ENABLED ?? "").trim().toLowerCase() === "true";
}
