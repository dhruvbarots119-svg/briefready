import { describe, expect, it } from "vitest";
import { analyzeRequest } from "@/lib/engine/analyze";
import { summarize } from "@/lib/engine/summary";
import { findVagueTerms } from "@/lib/engine/vague";
import { requestSchema } from "@/lib/schema";

describe("plain summary", () => {
  it("says what they want, what they hinted at and what they left out", () => {
    const s = summarize(analyzeRequest("build me a sexxy website asap, budget is low").points);
    expect(s.wants).toBe("They want a website.");
    expect(s.unclear.map((u) => u.field)).toEqual(expect.arrayContaining(["deadline", "budget"]));
    expect(s.missing).toContain("decider");
    expect(s.empty).toBe(false);
  });
  it("admits when it finds nothing", () => {
    expect(summarize(analyzeRequest("Necesito una página web para mi restaurante").points).empty).toBe(true);
  });
});

describe("slang and Hinglish", () => {
  it("flags misspelt and slang style words", () => {
    expect(findVagueTerms("build me a sexxy website").map((v) => v.quote)).toEqual(["sexxy"]);
    expect(findVagueTerms("make it awesome and catchy").map((v) => v.quote)).toEqual(["awesome", "catchy"]);
  });
  it("leaves ordinary words alone", () => {
    expect(findVagueTerms("a site for our hot dog stand, with a menu page")).toEqual([]);
  });
  it("reads common Hinglish", () => {
    const a = analyzeRequest("mujhe ek website chahiye jaldi, budget kam hai");
    expect(a.points.find((p) => p.field === "project")?.status).toBe("confirmed");
    expect(a.vague.map((v) => v.quote)).toEqual(expect.arrayContaining(["jaldi"]));
  });
});

describe("message guard", () => {
  it("refuses empty and too-short messages", () => {
    expect(requestSchema.safeParse({ request: "" }).success).toBe(false);
    expect(requestSchema.safeParse({ request: "hi" }).success).toBe(false);
    expect(requestSchema.safeParse({ request: "need a website" }).success).toBe(true);
  });
});
