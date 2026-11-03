import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// Start every new page at the top; restore the saved position on browser back/forward.
const STORAGE_KEY = "dn-scroll-positions";
const MAX_RESTORE_MS = 2500;

const readPositions = (): Record<string, number> => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
};

const writePositions = (positions: Record<string, number>) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
  } catch {
    /* storage full or blocked — in-memory copy still works */
  }
};

const ScrollToTop = () => {
  const location = useLocation();
  const navType = useNavigationType();
  const positions = useRef<Record<string, number>>(readPositions());
  const currentKey = useRef(location.key);
  const restoring = useRef(false);

  // Remember the scroll offset of the entry currently on screen.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (restoring.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        positions.current[currentKey.current] = window.scrollY;
        writePositions(positions.current);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useLayoutEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    currentKey.current = location.key;

    if (navType !== "POP") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      return;
    }

    const target = positions.current[location.key] ?? 0;
    window.scrollTo({ top: target, left: 0, behavior: "instant" as ScrollBehavior });
    if (target === 0) return;

    // The page may still be rendering its content; keep retrying until it is tall enough.
    restoring.current = true;
    const started = Date.now();
    let frame = 0;
    const stop = () => {
      restoring.current = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
    };
    const tick = () => {
      window.scrollTo({ top: target, left: 0, behavior: "instant" as ScrollBehavior });
      if (Math.abs(window.scrollY - target) <= 2 || Date.now() - started > MAX_RESTORE_MS) {
        stop();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    frame = requestAnimationFrame(tick);
    return stop;
  }, [location.key, navType]);

  return null;
};

export default ScrollToTop;
