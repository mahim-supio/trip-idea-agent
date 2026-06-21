// Loads .env files for non-Next entry points (CLI, eval). Next.js loads env on
// its own, so this is a no-op there. Uses Node's built-in loader (Node >= 20.12).

let loaded = false;

export function loadEnvFiles(): void {
  if (loaded) return;
  loaded = true;
  const loadEnvFile = (process as unknown as { loadEnvFile?: (p: string) => void })
    .loadEnvFile;
  if (typeof loadEnvFile !== "function") return;
  for (const file of [".env.local", ".env"]) {
    try {
      loadEnvFile(file);
    } catch {
      // file absent — ignore
    }
  }
}
