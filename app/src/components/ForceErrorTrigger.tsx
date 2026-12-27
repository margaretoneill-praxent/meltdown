/**
 * Development-only review aid for the error screen (Req 1.6). With the URL
 * query `?force-error=1` it throws during render. main.tsx only mounts it
 * behind `import.meta.env.DEV`, so production builds drop it entirely.
 */
export function ForceErrorTrigger(): null {
  if (new URLSearchParams(window.location.search).get("force-error") === "1") {
    throw new Error("Forced render error for review");
  }
  return null;
}
