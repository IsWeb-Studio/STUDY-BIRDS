import { useSyncExternalStore } from "react";

let visible = false;
const listeners = new Set<() => void>();

/** The home ticket reports here, so the assistant and the lead prompt can stay out of its way. */
export const setHeroVisible = (value: boolean) => {
  if (value === visible) return;
  visible = value;
  listeners.forEach((listener) => listener());
};

export const useHeroVisible = () =>
  useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => visible, () => false);
