"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { lookForNews, nowShowing } from "./news";

/** Looks for news every minute while the page is on screen, and at once when the reader comes back to it. */
export function KeepFresh({ print, every = 60_000 }: { print: string; every?: number }) {
  const router = useRouter();
  useEffect(() => nowShowing(print), [print]);
  useEffect(() => {
    let last = Date.now();
    const look = () => {
      if (document.hidden || Date.now() - last < 5_000) return;
      last = Date.now();
      lookForNews(router.refresh).catch((e: unknown) => console.warn("Could not look for news", e));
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
