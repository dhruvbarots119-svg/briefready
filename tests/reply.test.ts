import { describe, expect, it } from "vitest";
import { analyzeRequest } from "@/lib/engine/analyze";
import { buildQuestions, fieldStatuses } from "@/lib/engine/outputs";
import { readReply } from "@/lib/engine/reply";
import type { FieldId, Point } from "@/lib/engine/types";
import { nameFor } from "@/lib/projects";
import { projectSchema } from "@/lib/schema";
import { GHOSTS, SAMPLES, sampleReply } from "@/lib/samples";

const start = analyzeRequest("Build a modern website quickly.");
const asked = buildQuestions(start.points, start.vague);
const n = (field: FieldId) => asked.findIndex((q) => q.field === field) + 1;
const get = (points: Point[], field: FieldId) => points.filter((p) => p.field === field);

describe("numbered replies", () => {
  it("put each answer with the question it belongs to", () => {
    const r = readReply(`Hi!\n${n("deadline")}. 14 February 2027\n${n("features")}. Order cakes online\n${n("pages")}) Home, menu, contact\nThanks`, asked, start.points);
    expect(get(r.points, "deadline")).toMatchObject([{ status: "confirmed", detail: "14 February 2027", source: "reply" }]);
    expect(get(r.points, "features")).toMatchObject([{ status: "confirmed", detail: "Order cakes online" }]);
    expect(get(r.points, "pages")).toMatchObject([{ status: "confirmed", detail: "Home, menu, contact" }]);
    expect(r.settled).toEqual(["Deadline", "Features", "Pages"]);
  });
  it("keep answers that don't settle anything Unclear", () => {
    const r = readReply(`${n("deadline")}. as soon as you can, soon\n${n("features")}. not sure yet\n${n("budget")}. around 50000`, asked, start.points);
    for (const f of ["deadline", "features", "budget"] as const) expect(get(r.points, f)[0].status, f).toBe("unclear");
    expect(r.settled).toEqual([]);
  });
  it("accept skipped numbers and answers over two lines", () => {
    const r = readReply(`${n("deadline")}. 1 March 2027\n${n("budget")}. ₹50,000\nincluding hosting`, asked, start.points);
    expect(get(r.points, "budget")).toMatchObject([{ status: "confirmed", detail: "₹50,000 including hosting" }]);
    expect(get(r.points, "pages")[0].status).toBe("missing");
  });
  it("match one line per question when there are no numbers", () => {
    const lines = asked.map((q) => (q.field === "deadline" ? "1 March 2027" : q.field === "budget" ? "₹50,000" : "Customers order online"));
    const r = readReply(lines.join("\n"), asked, start.points);
    expect(get(r.points, "deadline")[0].detail).toBe("1 March 2027");
    expect(get(r.points, "budget")[0].detail).toBe("₹50,000");
  });
});

describe("free-text replies", () => {
  it("find answers inside ordinary sentences", () => {
    const r = readReply("Our budget is ₹80,000. We need it live by 5 April 2027. Dr. Mehta will give final approval.", asked, start.points);
    for (const f of ["budget", "deadline", "decider"] as const) expect(get(r.points, f)[0].status, f).toBe("confirmed");
  });
  it("let a newer date replace an older one", () => {
    const first = readReply("We need it live by 5 April 2027.", asked, start.points);
    const second = readReply("Sorry, we need it live by 20 April 2027.", asked, first.points, 2);
    expect(get(second.points, "deadline")).toMatchObject([{ detail: "20 April 2027" }]);
  });
  it("change nothing when there is nothing to place", () => {
    const r = readReply("Thanks, will look at this tonight!", asked, start.points);
    expect(r.settled).toEqual([]);
    expect(r.points).toEqual(start.points);
  });
});

it("never quotes anything the client didn't write, and never repeats an id", () => {
  for (const text of [...GHOSTS, ...SAMPLES.map((s) => s.text)]) {
    const a = analyzeRequest(text), qs = buildQuestions(a.points, a.vague), reply = sampleReply(qs, text), r = readReply(reply, qs, a.points);
    for (const p of r.points) if (p.source === "reply") expect(reply).toContain(p.quote);
    expect(new Set(r.points.map((p) => p.id)).size).toBe(r.points.length);
    const open = (points: Point[]) => fieldStatuses(points).filter((d) => d.status !== "confirmed").length;
    expect(open(r.points)).toBeLessThan(open(a.points));
  }
});

describe("saved projects", () => {
  const good = { ...start, id: "a", title: "t", updated: 1, example: false, intro: "", waiting: false, rounds: [], whys: {} };
  it("load when well formed and are ignored when damaged", () => {
    expect(projectSchema.safeParse(JSON.parse(JSON.stringify(good))).success).toBe(true);
    expect(projectSchema.safeParse({ ...good, points: "oops" }).success).toBe(false);
  });
  it("are named after the client's first words", () => {
    expect(nameFor("Hi! I run a small bakery in Pune and we need a website where people order.")).toBe("I run a small bakery in Pune and we need a…");
    expect(nameFor("Build a modern website quickly.")).toBe("Build a modern website quickly");
  });
});
