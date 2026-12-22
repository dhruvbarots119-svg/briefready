import { describe, expect, it } from "vitest";
import { analyzeRequest } from "@/lib/engine/analyze";
import { SAMPLES } from "@/lib/samples";
import { projectSchema, type Project } from "@/lib/schema";
import { packProject, placeProject, SHARE_PREFIX, unpackProject } from "@/lib/share";

const make = (id: string, text = SAMPLES[0].text): Project =>
  projectSchema.parse({ ...analyzeRequest(text), id, title: "दुकान website ₹20k 🎂", updated: 1, example: false, intro: "Hi!", waiting: false, rounds: [], whys: {} });

describe("project links", () => {
  it("carry a project across unchanged, in link-safe letters", async () => {
    const p = make("a"), link = await packProject(p);
    expect(link).toMatch(/^open=[\w-]+$/);
    expect(await unpackProject(link)).toEqual(p);
  });
  it("stay a sensible length for the longest message", async () => {
    const link = await packProject(make("a", `${SAMPLES.map((s) => s.text).join("\n")}`.slice(0, 5000)));
    expect(link.length).toBeLessThan(12_000);
  });
  it("are refused when damaged, cut short, oversized or not a project", async () => {
    const link = await packProject(make("a"));
    expect(await unpackProject(link.slice(0, -40))).toBeNull();
    expect(await unpackProject(`${SHARE_PREFIX}%%%`)).toBeNull();
    expect(await unpackProject(await packProject({ hello: 1 } as unknown as Project))).toBeNull();
    expect(await unpackProject(await packProject({ ...make("a"), title: "x".repeat(500_000) }))).toBeNull();
  });
  it("never overwrite a project already here", () => {
    const mine = make("a"), changed = { ...make("a"), title: "Edited elsewhere" };
    expect(placeProject(mine, [mine], () => "new")).toEqual({ project: null, id: "a" });
    expect(placeProject(changed, [mine], () => "new")).toMatchObject({ id: "new", project: { title: "Edited elsewhere" } });
    expect(placeProject(changed, [], () => "new").id).toBe("a");
  });
});
