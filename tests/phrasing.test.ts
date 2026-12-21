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
});
