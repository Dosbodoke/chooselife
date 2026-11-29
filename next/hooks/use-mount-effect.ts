import { useEffect } from "react";

// Escape hatch for one-time sync with an external system on mount. Prefer
// derived state, event handlers or react-query before reaching for this.
export function useMountEffect(effect: () => void | (() => void)) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(effect, []);
}
