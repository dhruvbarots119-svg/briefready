import { describe, expect, it } from "vitest";
import { analyzeRequest } from "@/lib/engine/analyze";
import { fieldStatuses } from "@/lib/engine/outputs";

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
