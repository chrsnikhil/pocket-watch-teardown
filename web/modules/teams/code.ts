/** The team's number as everyone sees it, such as WW-04. */
export const teamId = (number: number) => `WW-${String(number).padStart(2, "0")}`;

const LENGTH = 8;
/** The team code in whatever was typed or pasted: small letters, dashes, or the whole link that ends in it. */
export const codeFrom = (text: string) =>
  text
    .slice(text.lastIndexOf("#") + 1)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, LENGTH);
export const isCode = (code: string) => code.length === LENGTH;
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** The code sits behind #, which browsers never send to a server, so it stays out of every log on the way. */
export const joinLink = (site: string, code: string) => `${site}/sign-in#${code}`;

/** What an organiser sends to a team leader. */
export const invitation = (
  { name, number, code }: { name: string; number: number; code: string },
  event: string,
  site: string,
) =>
  `Hi ${name}! Your team is in ${event}. Your team ID is ${teamId(number)}.\n\nOpen your team page: ${joinLink(site, code)}\nTeam code: ${showCode(code)}\n\nEach member opens the link, picks their own name and chooses a password. Share this only with your team.`;
