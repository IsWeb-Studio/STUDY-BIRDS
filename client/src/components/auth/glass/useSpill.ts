import { useCallback, useRef } from "react";
import { useGlass } from "./GlassAuthLayout";
import { spillPassword } from "./passwordSpill";

/**
 * Throws a refused password or code out of its field. Put `stage` on the form.
 * Call `spill(count)` with the length of what was refused, before the field is emptied.
 */
export const useSpill = <T extends HTMLElement>() => {
  const stage = useRef<T>(null), glass = useGlass();
  const spill = useCallback((count: number, field = 'input[autocomplete="current-password"]') => {
    glass.refog();
    const root = stage.current, input = root?.querySelector<HTMLInputElement>(field), box = input?.closest<HTMLElement>("[data-glass-box]"), floor = root?.querySelector<HTMLElement>("[data-glass-submit]");
    if (root && input && box && floor && typeof matchMedia === "function") void spillPassword({ box, input, stage: root, floor, count });
  }, [glass]);
  return { stage, spill };
};
