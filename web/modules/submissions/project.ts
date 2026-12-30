/** What a team builds and hands in. The database holds the same limits; these exist to help before anything is sent. */
export interface StoredFile {
  path: string;
  name: string;
  size: number;
}
export interface ProjectTexts {
  name: string;
  pitch: string;
  problem: string;
  live_url: string;
  repo_url: string;
  video_url: string;
}
export interface Project extends ProjectTexts {
  slides: StoredFile | null;
  zip: StoredFile | null;
  updated_at: string;
}
export type HandedIn = Omit<Project, "updated_at">;
export interface Submission {
  version: number;
  by: string;
  at: string;
  project: HandedIn;
}
export type ProjectState = "early" | "open" | "closed";

export const EMPTY_PROJECT: Project = {
  name: "",
  pitch: "",
  problem: "",
  live_url: "",
  repo_url: "",
  video_url: "",
  slides: null,
  zip: null,
  updated_at: "1970-01-01T00:00:00Z",
};

export interface TextPart {
  key: keyof ProjectTexts;
  label: string;
  hint: string;
  max: number;
  kind: "line" | "text" | "link";
  optional?: true;
}
export const TEXTS: readonly TextPart[] = [
  { key: "name", label: "Project name", hint: "", max: 80, kind: "line" },
  {
    key: "pitch",
    label: "In one line",
    hint: "What it does, for someone who has never seen it.",
    max: 160,
    kind: "line",
  },
  {
    key: "problem",
    label: "The problem you solve",
    hint: "Who has this problem, and how your project helps them.",
    max: 1500,
    kind: "text",
  },
  {
    key: "live_url",
    label: "Live link",
    hint: "Your project, open to anyone without signing in.",
    max: 300,
    kind: "link",
  },
  {
    key: "repo_url",
    label: "Code link",
    hint: "A GitHub or GitLab repository with a README. Make it public, or the judges cannot open it.",
    max: 300,
    kind: "link",
  },
  {
    key: "video_url",
    label: "Demo video",
    hint: "A link to a short video, if you made one.",
    max: 300,
    kind: "link",
    optional: true,
  },
];

export type FileKind = "slides" | "zip";
export interface FilePart {
  key: FileKind;
  label: string;
  hint: string;
  max: number;
  types: Record<string, string>;
  optional?: true;
}
const MB = 1024 * 1024;
export const FILES: readonly FilePart[] = [
  {
    key: "slides",
    label: "Slides",
    hint: "PDF or PowerPoint, up to 5 MB.",
    max: 5 * MB,
    types: {
      pdf: "application/pdf",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      ppt: "application/vnd.ms-powerpoint",
    },
  },
  {
    key: "zip",
    label: "Project ZIP",
    hint: "Not needed, because the code link is enough. Up to 10 MB, without node_modules.",
    max: 10 * MB,
    types: { zip: "application/zip" },
    optional: true,
  },
];

/** Everything that must be there before a project can be handed in, in the order a team meets it. */
export const REQUIRED = [...TEXTS, ...FILES].filter((part) => !part.optional);
export const isDone = (p: HandedIn, key: keyof HandedIn) => !!p[key];
export const missing = (p: HandedIn) => REQUIRED.filter(({ key }) => !isDone(p, key));
/** The names of the parts that differ, for "you have changed ... since". */
export const changes = (now: HandedIn, then: HandedIn) =>
  [...TEXTS, ...FILES]
    .filter(({ key }) => {
      const a = now[key];
      const b = then[key];
      return typeof a === "object" || typeof b === "object"
        ? (a as StoredFile | null)?.path !== (b as StoredFile | null)?.path
        : a !== b;
    })
    .map((p) => p.label.toLowerCase());

/** Fixes what people really paste: no https, a link to one branch, the address that git uses. */
export function tidyText(key: keyof ProjectTexts, value: string): string {
  const text = value.trim();
  if (!text || !key.endsWith("_url")) return text;
  const link =
    /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^localhost:/i.test(text) ? text : `https://${text}`;
  return key === "repo_url"
    ? link
        .replace(/^http:/i, "https:")
        .replace(/^https:\/\/www\./i, "https://")
        .replace(/^(https:\/\/[^/]+\/[^/]+\/[^/?#]+)(\/(tree|blob|-)\/.*|[?#].*)$/i, "$1")
        .replace(/\.git\/?$/i, "")
    : link;
}

const LINK = /^https?:\/\/[^\s"<>]+\.[^\s"<>]+$/;
const REPOSITORY = /^https:\/\/(github|gitlab)\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
const AT_HOME = /^https?:\/\/(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|\[)/i;
/** Why a value cannot be saved, or an empty string. An empty field is fine to save; it is only not finished. */
export function textProblem(key: keyof ProjectTexts, value: string): string {
  const text = tidyText(key, value);
  const { max, kind } = TEXTS.find((t) => t.key === key)!;
  if (!text) return "";
  if ([...text].length > max) return `Use ${max} characters or fewer.`;
  if (kind !== "link") return "";
  if (AT_HOME.test(text))
    return "This address opens only on your own computer. Put the project online first, for example on Vercel, Netlify or GitHub Pages.";
  if (key === "repo_url")
    return REPOSITORY.test(text)
      ? ""
      : "Use the address of the repository itself, like https://github.com/your-name/your-project.";
  return LINK.test(text)
    ? ""
    : "This is not a full web address. It should look like https://your-project.vercel.app.";
}

export const sizeText = (bytes: number) =>
  bytes < MB / 10 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MB).toFixed(1)} MB`;
