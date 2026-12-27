/**
 * Builds an `aria-describedby` value from id lists: tokens keep their order,
 * empty tokens and duplicates are dropped, and `undefined` means no attribute.
 */
export function joinDescribedBy(
  ...lists: Array<string | undefined>
): string | undefined {
  const seen = new Set<string>();
  for (const list of lists) {
    for (const token of (list ?? "").split(/\s+/)) {
      if (token) seen.add(token);
    }
  }
  return seen.size > 0 ? [...seen].join(" ") : undefined;
}
