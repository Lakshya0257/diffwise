import { useEffect, useRef } from "react";

export const usePolling = (task: () => Promise<void> | void, intervalMs: number, deps: readonly unknown[]): void => {
  const taskRef = useRef(task);
  taskRef.current = task;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async (): Promise<void> => {
      try {
        await taskRef.current();
      } finally {
        if (!cancelled) timer = setTimeout(tick, document.hidden ? intervalMs * 4 : intervalMs);
      }
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [intervalMs, ...deps]);
};
