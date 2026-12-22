import { describe, expect, it } from "vitest";
import { analyzeRequest } from "@/lib/engine/analyze";
import { buildQuestions, fieldStatuses } from "@/lib/engine/outputs";
import { SAMPLES, sampleReply } from "@/lib/samples";

const status = (text: string) => Object.fromEntries(fieldStatuses(analyzeRequest(text).points).map((d) => [d.field, d.status]));

describe("everyday phrasing", () => {
  it("reads “can pay 15k” as a budget, not online payments", () => {
    const s = status("need landing page for my startup, can pay 15k, by next friday");
    expect(s.budget).toBe("unclear");
    expect(s.payments).toBe("missing");
  });
  it("reads Hindi amounts and durations", () => {
    const s = status("Mujhe apni dukaan ke liye ek website chahiye, budget 20 hazaar, 2 hafte mein chahiye");
    expect(s.budget).toBe("confirmed");
    expect(s.deadline).toBe("unclear");
  });
  it("treats an open price or timeline as unclear and finds who signs off", () => {
    const s = status("Can you redo our company site? Our marketing head Priya signs off. Timeline flexible. Price negotiable.");
    expect(s.decider).toBe("confirmed");
    expect(s.deadline).toBe("unclear");
    expect(s.budget).toBe("unclear");
  });
  it("reads “no payments needed” as ruled out, and quotes the “No”", () => {
    const pay = (t: string) => analyzeRequest(t).points.find((p) => p.field === "payments")!;
    expect(pay("We need an app for our school. No payments needed.")).toMatchObject({ status: "confirmed", detail: "No online payments", quote: "No payments needed" });
    expect(pay("We need a booking system. We don't need online payments because patients pay at the desk.").quote).toBe("don't need online payments");
    expect(pay("We need an app for our school. No payments yet, maybe later.").status).not.toBe("confirmed");
  });
  it("keeps the negative in a quote about having no budget", () => {
    const b = analyzeRequest("We need an app. We do not have a budget yet.").points.find((p) => p.field === "budget")!;
    expect(b.status).toBe("unclear");
    expect(b.quote).toContain("do not have a budget");
  });
});

describe("misspelled requests", () => {
  it("still reads what is being asked for", () => {
    const p = analyzeRequest("i ned a webiste for my gym").points.find((x) => x.field === "project")!;
    expect(p).toMatchObject({ status: "confirmed", detail: "Website", quote: "webiste" });
  });
});

describe("unusual wording", () => {
  const got = (text: string, field: string) => analyzeRequest(text).points.find((p) => p.field === field)!;
  it.each([
    ["We want a webpage for our NGO so donors can chip in online.", "project", "confirmed", "want a webpage"],
    ["We're after an online presence for our yoga studio.", "project", "unclear", "online presence"],
    ["Our ceiling is Rs 60,000. Not a rupee more.", "budget", "confirmed", "Rs 60,000"],
    ["The total cost should not exceed 50000 rupees.", "budget", "confirmed", "50000 rupees"],
    ["Got about 30 grand to play with.", "budget", "unclear", "about 30 grand"],
    ["We need a website. Funds are tight.", "budget", "unclear", "Funds are tight"],
    ["Please make an app to help farmers check crop prices.", "audience", "confirmed", "farmers"],
    ["It's for housewives mostly.", "audience", "confirmed", "housewives"],
    ["My wife has the last word on everything.", "decider", "confirmed", "My wife has the last word on everything"],
    ["Run everything past Meera before it goes live.", "decider", "confirmed", "Run everything past Meera before it goes live"],
    ["We need five screens.", "pages", "confirmed", "five screens"],
    ["I'll write the wording myself.", "content", "confirmed", "I'll write the wording"],
  ])("%s → %s %s", (text, field, status, quote) => {
    expect(got(text, field)).toMatchObject({ status, quote });
  });
  it("isn't fooled by look-alikes", () => {
    expect(got("Staff must log in every day.", "audience").quote).toBe("Staff");
    expect(got("We need a site where you log in.", "audience").status).toBe("missing");
    expect(got("We need a website for our kids clothing store.", "audience").status).toBe("missing");
    expect(got("We need a store for gifts not more than ₹500.", "budget").status).not.toBe("confirmed");
  });
});

describe("Hindi script", () => {
  const read = (text: string) => Object.fromEntries(analyzeRequest(text).points.map((p) => [p.field, `${p.status}: ${p.quote ?? ""}`]));
  it("finds the project, amount and rough date", () => {
    expect(read("मुझे अपनी दुकान के लिए वेबसाइट चाहिए। बजट 20 हज़ार रुपये है। दिवाली से पहले चाहिए।")).toMatchObject({
      project: "confirmed: वेबसाइट", budget: "confirmed: 20 हज़ार रुपये", deadline: "unclear: दिवाली से पहले",
    });
  });
  it("reads the same words typed without the dot", () => {
    expect(read("बजट 20 हजार रुपये है, वेबसाइट चाहिए।").budget).toBe("confirmed: 20 हजार रुपये");
  });
  it("keeps rounded and tentative details unclear", () => {
    expect(read("वेबसाइट चाहिए। बजट लगभग 30 हज़ार है।").budget).toMatch(/^unclear/);
    expect(read("शायद ऑनलाइन बुकिंग भी चाहिए।").features).toMatch(/^unclear/);
  });
  it("reads what is ruled out", () => {
    const a = analyzeRequest("वेबसाइट चाहिए, ऑनलाइन पेमेंट नहीं चाहिए।");
    expect(a.points.find((p) => p.field === "payments")).toMatchObject({ status: "confirmed", detail: "No online payments" });
    expect(a.points.find((p) => p.field === "project")!.status).toBe("confirmed");
  });
  it("flags vague words", () => {
    expect(analyzeRequest("सस्ती और अच्छी वेबसाइट चाहिए, जल्दी।").vague.map((v) => v.quote)).toEqual(["सस्ती", "अच्छी", "जल्दी"]);
  });
});

describe("sample replies", () => {
  it("answer the sample they belong to", () => {
    for (const s of SAMPLES.filter((x) => x.id === "booking" || x.id === "crm")) {
      const a = analyzeRequest(s.text);
      const reply = sampleReply(buildQuestions(a.points, a.vague), s.text);
      expect(reply).not.toMatch(/cake|menu|theobroma|sister|order/i);
    }
  });
});
