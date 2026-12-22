import { projectSchema, type Project } from "./schema";

/**
 * A project packed into a link, so it can be opened on another device without an account.
 * It sits after the #, which browsers never send to a server.
 */
export const SHARE_PREFIX = "open=";
/** Far more than a real project needs. Stops a tiny link from unpacking into something huge. */
const MOST_BYTES = 400_000;

async function pump(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MOST_BYTES) { await reader.cancel(); throw new Error("too big"); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function packProject(p: Project): Promise<string> {
  const zipped = await pump(new TextEncoder().encode(JSON.stringify(p)), new CompressionStream("deflate-raw"));
  let raw = "";
  for (const b of zipped) raw += String.fromCharCode(b);
  return SHARE_PREFIX + btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Returns null for anything damaged, cut short or not a project. */
export async function unpackProject(hash: string): Promise<Project | null> {
  try {
    const raw = atob(hash.slice(SHARE_PREFIX.length).replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder().decode(await pump(Uint8Array.from(raw, (c) => c.charCodeAt(0)), new DecompressionStream("deflate-raw")));
    const parsed = projectSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

/** Adds a linked project without ever overwriting one already here. Returns the id to open. */
export function placeProject(incoming: Project, here: Project[], newId: () => string): { project: Project | null; id: string } {
  const same = (a: Project, b: Project) => JSON.stringify({ ...a, id: "", updated: 0 }) === JSON.stringify({ ...b, id: "", updated: 0 });
  const twin = here.find((p) => same(projectSchema.parse(p), incoming));
  if (twin) return { project: null, id: twin.id };
  const taken = incoming.id === "example" || here.some((p) => p.id === incoming.id);
  const project = { ...incoming, id: taken ? newId() : incoming.id };
  return { project, id: project.id };
}
