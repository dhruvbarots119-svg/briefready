import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analyze/route";
import { mergeAi } from "@/lib/ai/merge";
import { analyzeRequest } from "@/lib/engine/analyze";
import { buildBrief } from "@/lib/engine/outputs";
import { rateLimit } from "@/lib/rate-limit";
import { reviewRequest } from "@/lib/review";
import { MAX_REQUEST, type AiOutput } from "@/lib/schema";

const TEXT = "Build a website. We must offer gift cards. Maybe a loyalty club. Finish it quickly.";
const point = (over: Partial<AiOutput["points"][number]>) => ({ field: "features" as const, label: "Gift cards", status: "confirmed" as const, quote: "offer gift cards", note: "Asked for.", ...over });
const reply = (output: unknown, status = 200) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof output === "string" ? output : JSON.stringify(output) }] } }] }), { status });

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("checking AI output", () => {
  const merge = (...points: AiOutput["points"]) => mergeAi(analyzeRequest(TEXT), { points, vague: [] });

  it("accepts a real quote and puts the client's words in the brief", () => {
    const a = merge(point({ label: "Gift cards worth ₹9,999" }));
    expect(a.points.find((p) => p.source === "ai")).toMatchObject({ status: "confirmed", quote: "offer gift cards", detail: "offer gift cards" });
    expect(JSON.stringify(buildBrief(a.points))).not.toContain("9,999");
  });
  it("never confirms an invented quote", () => {
    const a = merge(point({ quote: "sell gift cards to everyone" }));
    const p = a.points.find((x) => x.source === "ai")!;
    expect(p.status).toBe("unclear");
    expect(p.quote).toBeUndefined();
    expect(p.detail).toBe("");
  });
  it("downgrades a real quote from a tentative sentence", () => {
    expect(merge(point({ label: "Loyalty", quote: "a loyalty club" })).points.find((p) => p.source === "ai")!.status).toBe("unclear");
  });
  it("never lets AI confirm a deadline or budget, or overrule the rules", () => {
    const a = merge(point({ field: "budget", quote: "gift cards" }), point({ field: "deadline", quote: "Finish it quickly" }));
    expect(a.points.find((p) => p.field === "budget")!.status).toBe("unclear");
    expect(a.points.filter((p) => p.field === "deadline")).toMatchObject([{ source: "rules", status: "unclear" }]);
  });
  it("doesn't accept a product as the audience", () => {
    const audience = (text: string, quote: string) =>
      mergeAi(analyzeRequest(text), { points: [point({ field: "audience", quote })], vague: [] }).points.find((p) => p.field === "audience")!;
    expect(audience("We need an online store for shoes.", "shoes").status).toBe("missing");
    expect(audience("We need an online store for new dads.", "new dads")).toMatchObject({ status: "confirmed", source: "ai" });
  });
  it("drops vague terms that aren't in the request", () => {
    const a = mergeAi(analyzeRequest(TEXT), { points: [], vague: [{ quote: "luxurious", why: "x" }, { quote: "loyalty club", why: "Not defined." }] });
    expect(a.vague.map((v) => v.quote)).toEqual(["loyalty club", "quickly"]);
  });
});

describe("AI vague terms", () => {
  it("drops plain nouns and keeps real judgement words", () => {
    const text = "I want a website for my shop, quite classic.";
    const vague = mergeAi(analyzeRequest(text), { points: [], vague: [{ quote: "shop", why: "x" }, { quote: "classic", why: "Taste." }] }).vague.map((v) => v.quote);
    expect(vague).toContain("classic");
    expect(vague).not.toContain("shop");
  });
});

/** Skips the pauses between tries. */
async function quickly<T>(work: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(11_000);
  return work;
}

describe("falling back when AI fails", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const rules = analyzeRequest(TEXT);
  it.each([
    ["network error", () => Promise.reject(new TypeError("fetch failed"))],
    ["timeout", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
    ["server error", () => Promise.resolve(reply({}, 503))],
    ["invalid JSON", () => Promise.resolve(reply("not json"))],
    ["wrong shape", () => Promise.resolve(reply({ points: [{ field: "nonsense" }], vague: [] }))],
    ["empty reply", () => Promise.resolve(new Response("{}"))],
  ])("returns the rules result after a %s", async (_name, impl) => {
    vi.stubGlobal("fetch", vi.fn(impl));
    expect(await quickly(reviewRequest(TEXT, "test-key"))).toEqual(rules);
  });
  it("starts a second try beside a stalled one, and calls off the loser", async () => {
    let stalled: AbortSignal | null | undefined;
    const fetchMock = vi.fn()
      .mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_, stop) => { stalled = init.signal; init.signal!.addEventListener("abort", () => stop(new Error("aborted"))); }))
      .mockResolvedValueOnce(reply({ points: [point({})], vague: [] }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await quickly(reviewRequest(TEXT, "test-key"))).engine).toBe("rules+ai");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(stalled!.aborted).toBe(true);
  });
  it("doesn't retry a refused key", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(reply({}, 403)));
    vi.stubGlobal("fetch", fetchMock);
    expect(await quickly(reviewRequest(TEXT, "test-key"))).toEqual(rules);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("tries once more when Gemini is busy", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply({}, 503)).mockResolvedValueOnce(reply({ points: [point({})], vague: [] }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await quickly(reviewRequest(TEXT, "test-key"))).engine).toBe("rules+ai");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("makes no AI call without a key", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await reviewRequest(TEXT, "")).toEqual(rules);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("uses a valid reply, and sends the key in a header, not the URL", async () => {
    const fetchMock = vi.fn((..._args: [string, RequestInit]) => { void _args; return Promise.resolve(reply({ points: [point({})], vague: [] })); });
    vi.stubGlobal("fetch", fetchMock);
    expect((await reviewRequest(TEXT, "test-key")).engine).toBe("rules+ai");
    expect(fetchMock.mock.calls[0][0]).not.toContain("test-key");
  });
});

describe("API route", () => {
  const post = (body: string, ip: string) => POST(new Request("http://localhost/api/analyze", { method: "POST", body, headers: { "x-real-ip": ip } }));
  beforeEach(() => vi.stubEnv("GEMINI_API_KEY", ""));
  it("reviews a valid request", async () => {
    const res = await post(JSON.stringify({ request: TEXT }), "a");
    expect(res.status).toBe(200);
    expect((await res.json()).engine).toBe("rules");
  });
  it("rejects empty, oversized and malformed input", async () => {
    for (const body of ["not json", "{}", JSON.stringify({ request: "  ?! " }), JSON.stringify({ request: "a".repeat(MAX_REQUEST + 1) })])
      expect((await post(body, "b")).status).toBe(400);
  });
  it("limits repeated calls and recovers after a minute", () => {
    for (let i = 0; i < 20; i++) expect(rateLimit("c", 0)).toBe(0);
    expect(rateLimit("c", 0)).toBe(60);
    expect(rateLimit("other", 0)).toBe(0);
    expect(rateLimit("c", 60_001)).toBe(0);
  });
});
