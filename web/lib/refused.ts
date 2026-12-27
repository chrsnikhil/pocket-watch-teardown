/** The server said no, in words for the reader. Any other error means the request may not have arrived. */
export class Refused extends Error {}
export const NOT_SENT = "That did not go through. Check your connection and try again.";

/** Puts the short codes that the database's rules raise into words. An error it does not know is thrown as it is. */
export const refuser =
  (words: Record<string, string>) =>
  (error: { message: string } | null): void => {
    if (!error) return;
    const code = Object.keys(words).find((c) => error.message.includes(c));
    throw code ? new Refused(words[code]) : new Error(error.message);
  };
