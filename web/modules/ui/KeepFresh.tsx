"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reads the page again every minute while it is on screen, and at once when the reader comes back to it. */
export function KeepFresh({ every = 60_000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const look = () => {
      if (!document.hidden && Date.now() - last > 5_000) {
        last = Date.now();
        router.refresh();
      }
    };
    const timer = setInterval(look, every);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [router, every]);
  return null;
}
