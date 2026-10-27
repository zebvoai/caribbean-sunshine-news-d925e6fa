import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// Start every new page at the top; keep position on browser back/forward.
const ScrollToTop = () => {
  const { pathname } = useLocation();
  const navType = useNavigationType();
  useLayoutEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    if (navType !== "POP") window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname, navType]);
  return null;
};

export default ScrollToTop;
