export interface Announcement {
  id: number;
  body: string;
  created_at: string;
}

/** Splits text at web addresses so that a meeting link in an announcement can be tapped. */
export function linkParts(text: string): { text: string; href?: string }[] {
  return text
    .split(/(https:\/\/[^\s<>"]*[^\s<>".,;:!?)])/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith("https://")
        ? { text: part.replace("https://", ""), href: part }
        : { text: part },
    );
}
