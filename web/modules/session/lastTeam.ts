const KEY = "web-works-team";
/** The team code last used on this device, so a student types it once. Private browsing may refuse to keep it. */
export const lastTeam = {
  read(): string {
    try {
      return localStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  },
  keep(code: string) {
    try {
      localStorage.setItem(KEY, code);
    } catch {}
  },
  forget() {
    try {
      localStorage.removeItem(KEY);
    } catch {}
  },
};
