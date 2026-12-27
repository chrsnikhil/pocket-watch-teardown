import { useEffect, useState } from "react";

const EVERY = 5_000;

/** The time now by the server's clock, which told us it was `told`. A device whose own clock is wrong changes nothing. */
export function useTimeOf(told: string): number {
  const [passed, setPassed] = useState({ told, ms: 0 });
  useEffect(() => {
    const from = performance.now();
    const timer = setInterval(() => setPassed({ told, ms: performance.now() - from }), EVERY);
    return () => clearInterval(timer);
  }, [told]);
  return Date.parse(told) + (passed.told === told ? passed.ms : 0);
}
