/** Lume is the high-contrast look: pure black, and light like the glowing paint on a watch's hands. */
export type Theme = "studio" | "lume";
export const THEME_KEY = "web-works-theme";

/** Runs before the page is drawn, so the wrong colours never flash. A device that asks for more contrast starts in Lume. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t==="lume"||(!t&&matchMedia("(prefers-contrast: more)").matches))document.documentElement.dataset.theme="lume"`;

const CHANGED = "web-works-theme";
export const theme = {
  now: (): Theme => (document.documentElement.dataset.theme === "lume" ? "lume" : "studio"),
  /** `from` is where on the screen the change starts, in pixels. */
  set(next: Theme, from?: { x: number; y: number }) {
    const apply = () => {
      if (next === "lume") document.documentElement.dataset.theme = next;
      else delete document.documentElement.dataset.theme;
      dispatchEvent(new Event(CHANGED));
    };
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* private browsing: it lasts until the page closes */
    }
    if (from) {
      document.documentElement.style.setProperty("--from-x", `${from.x}px`);
      document.documentElement.style.setProperty("--from-y", `${from.y}px`);
    }
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      document.startViewTransition(apply);
    else apply();
  },
  /** Calls back at each change, for drawings that CSS cannot reach. Returns the way to stop. */
  watch(fn: () => void) {
    const call = () => fn();
    addEventListener(CHANGED, call);
    return () => removeEventListener(CHANGED, call);
  },
};
