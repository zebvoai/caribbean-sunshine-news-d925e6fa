import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { applyAdsForPath } from "@/lib/adsControl";

/** Keeps ads off the admin panel and on everywhere else as the reader moves between pages. */
const AdsRouteControl = () => {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    applyAdsForPath(pathname);
  }, [pathname]);
  return null;
};

export default AdsRouteControl;
