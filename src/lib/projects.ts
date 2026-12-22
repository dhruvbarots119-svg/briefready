import { projectSchema, type Project } from "./schema";

/** Projects live in this browser only. There is no account and nothing is uploaded to be stored. */
const KEY = "briefready-projects";
const MOST = 40;
const NONE: Project[] = [];
let cache: Project[] | undefined;
const watchers = new Set<() => void>();

function load(): Project[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.flatMap((x) => { const p = projectSchema.safeParse(x); return p.success ? [p.data] : []; }) : [];
  } catch { return []; }
}
function commit(next: Project[]) {
  cache = next.slice(0, MOST);
  // A full or blocked store still leaves the work usable until the tab closes.
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* Kept in memory. */ }
  watchers.forEach((w) => w());
}

export const allProjects = () => (cache ??= load());
export const noProjects = () => NONE;
export function watchProjects(fn: () => void) {
  // Another tab may be open on the same projects.
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = undefined; fn(); } };
  watchers.add(fn);
  addEventListener("storage", onStorage);
  return () => { watchers.delete(fn); removeEventListener("storage", onStorage); };
}
/** Adds a project, or puts an earlier version of it back. The latest one worked on comes first. */
export const saveProject = (p: Project) => commit([{ ...p, updated: Date.now() }, ...allProjects().filter((x) => x.id !== p.id)]);
export function patchProject(id: string, patch: Partial<Project>) {
  const now = allProjects().find((x) => x.id === id);
  if (now) saveProject({ ...now, ...patch });
}
export const removeProject = (id: string) => commit(allProjects().filter((x) => x.id !== id));

/** A short name taken from the client's own first words. */
export function nameFor(request: string): string {
  const line = request.trim().replace(/^(?:hi+|hello|hey|dear)\b[^.!,\n]*[.!,\n]\s*/i, "").split(/[.!?।\n]/)[0].trim() || request.trim();
  const short = line.length > 44 ? `${line.slice(0, 44).replace(/\s+\S*$/, "")}…` : line;
  return short.charAt(0).toUpperCase() + short.slice(1);
}
