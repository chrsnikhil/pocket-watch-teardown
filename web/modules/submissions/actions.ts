import { Refused, refuser } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import { supabaseEnv } from "@/lib/supabase/env";
import type { Json } from "@/lib/supabase/types";
import { extensionOf } from "./checkFile";
import { FILES, type FileKind, type Project, type StoredFile } from "./project";

const refuse = refuser({
  too_early: "Projects open when the hackathon starts.",
  closed:
    "The deadline has passed, so nothing more can be sent. If something went wrong, tell an EICON organiser now.",
  incomplete: "Something is still missing. Check the list and try again.",
  bad_file: "That file was not found or is too big. Choose it again.",
  "check constraint": "One of the links or texts is not in the right form.",
  not_in_team: "Your place in this team has changed. Reload this page.",
  not_allowed: "Only organisers can do this. Reload the page to sign in again.",
  "permission denied": "You are signed out. Reload this page to sign in again.",
});

/** The two things that can be done to a project. A student and an organiser reach them by different doors. */
export interface ProjectActions {
  save: (part: Partial<Project>) => Promise<Project>;
  handIn: () => Promise<void>;
}
type Answer = { data: unknown; error: { message: string } | null };
const done = ({ data, error }: Answer) => {
  refuse(error);
  return data;
};

export const studentActions: ProjectActions = {
  save: async (part) =>
    done(
      await browserClient()
        .rpc("save_project", { p: part as Json })
        .abortSignal(patience()),
    ) as Project,
  handIn: async () => {
    done(await browserClient().rpc("submit_project").abortSignal(patience()));
  },
};
export const organiserActions = (team: string): ProjectActions => ({
  save: async (part) =>
    done(
      await browserClient()
        .rpc("admin_save_project", { p_team: team, p: part as Json })
        .abortSignal(patience()),
    ) as Project,
  handIn: async () => {
    done(
      await browserClient().rpc("admin_submit_project", { p_team: team }).abortSignal(patience()),
    );
  },
});

const BUCKET = "projects";
const LONGEST = 5 * 60_000;
/** Sends a file straight from this device to storage. XMLHttpRequest, because fetch cannot say how much has gone. */
export async function upload(
  team: string,
  kind: FileKind,
  file: File,
  onProgress: (share: number) => void,
): Promise<StoredFile> {
  const {
    data: { session },
  } = await browserClient().auth.getSession();
  if (!session) throw new Refused("You are signed out. Reload this page to sign in again.");
  const { url, key } = supabaseEnv();
  const extension = extensionOf(file.name);
  const path = `${team}/${kind}/${crypto.randomUUID()}.${extension}`;
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${url}/storage/v1/object/${BUCKET}/${path}`);
    request.timeout = LONGEST;
    for (const [name, value] of Object.entries({
      authorization: `Bearer ${session.access_token}`,
      apikey: key,
      "content-type": FILES.find((f) => f.key === kind)!.types[extension],
    }))
      request.setRequestHeader(name, value);
    request.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    request.onload = () => {
      if (request.status < 300) return resolve();
      console.error("Storage refused a file", request.status, request.responseText);
      reject(
        request.status < 500
          ? new Refused(
              "Storage did not accept this file. The deadline may have passed, or the file may be too big.",
            )
          : new Error("Storage is not answering"),
      );
    };
    request.onerror = request.ontimeout = () => reject(new Error("The upload was cut off"));
    request.send(file);
  });
  return { path, name: file.name.normalize("NFC"), size: file.size };
}

/** Frees the space of files no longer needed. The database keeps any that are still part of a project or of what was handed in. */
export async function tidyAway(files: readonly (StoredFile | null | undefined)[]) {
  const paths = files.flatMap((f) => (f ? [f.path] : []));
  if (!paths.length) return;
  const { error } = await browserClient().storage.from(BUCKET).remove(paths);
  if (error) console.warn("An old file could not be removed", error.message);
}

export async function download({ path, name }: StoredFile) {
  const { data, error } = await browserClient()
    .storage.from(BUCKET)
    .createSignedUrl(path, 60, { download: name });
  if (error) throw new Error(error.message);
  const a = document.createElement("a");
  a.href = data.signedUrl;
  a.click();
}
