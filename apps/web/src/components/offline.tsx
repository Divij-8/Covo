"use client";
import { useEffect } from "react";

export function OfflineFallback() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .catch(() => {
          /* Private browsing can disable service workers. */
        });
    }
  }, []);
  return null;
}
