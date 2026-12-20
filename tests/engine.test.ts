import { describe, expect, it } from "vitest";
import { analyzeRequest } from "@/lib/engine/analyze";
import { FIELDS } from "@/lib/engine/fields";
import { allToMarkdown, buildBrief, buildDecisions, buildDeliverables, buildQuestions, fieldStatuses, questionsToMarkdown, replyText, TBC } from "@/lib/engine/outputs";
import { findQuote } from "@/lib/engine/text";
import type { FieldId, Point } from "@/lib/engine/types";
import { findVagueTerms } from "@/lib/engine/vague";
import { SAMPLES } from "@/lib/samples";

const of = (text: string, field: FieldId) => analyzeRequest(text).points.filter((p) => p.field === field);
const terms = (text: string) => findVagueTerms(text).map((v) => v.quote.toLowerCase());

describe("vague terms", () => {
  it("flags every term named in the spec, each with a reason", () => {
    for (const term of ["modern", "simple", "clean", "quickly", "ASAP", "cheap", "user-friendly"]) {
      const flags = findVagueTerms(`I want it ${term}.`);
      expect(flags.map((f) => f.quote)).toEqual([term]);
      expect(flags[0].why.length).toBeGreaterThan(20);
    }
  });
  it("records the exact position", () => {
    const text = "Make it Modern and user friendly";
    for (const f of findVagueTerms(text)) expect(text.slice(f.start, f.start + f.quote.length)).toBe(f.quote);
    expect(terms(text)).toEqual(["modern", "user friendly"]);
  });
  it("leaves words alone when they have a plain meaning", () => {
    expect(terms("We are a cleaning company with a fast food menu and latest news.")).toEqual([]);
  });
});

describe("quotes", () => {
  it("are word-for-word slices of the request in every sample", () => {
    for (const { text } of SAMPLES) {
      for (const p of analyzeRequest(text).points) {
        if (p.status === "missing") { expect(p.quote).toBeUndefined(); continue; }
        expect(p.quote, p.label).toBeTruthy();
        expect(text.slice(p.start, p.start! + p.quote!.length)).toBe(p.quote);
      }
    }
  });
  it("keep curly quotes and unusual spacing from the original", () => {
    const text = "We don’t need a blog.\u00a0Customers must order food.";
    for (const p of analyzeRequest(text).points) if (p.quote) expect(text).toContain(p.quote);
  });
  it("reject changed, partial-word and empty quotes", () => {
    expect(findQuote("Build a website", "a website")).toBe(6);
    expect(findQuote("Build a website", "a web")).toBe(-1);
    expect(findQuote("Build a website", "A Website")).toBe(-1);
    expect(findQuote("Build a website", "")).toBe(-1);
    expect(findQuote("Build a website.", ".")).toBe(-1);
  });
});

describe("missing fields", () => {
  it("lists every essential decision a one-liner leaves out", () => {
    const missing = analyzeRequest("Build a modern website quickly.").points.filter((p) => p.status === "missing").map((p) => p.field);
    expect(missing).toEqual(expect.arrayContaining(["pages", "features", "content", "budget", "hosting", "payments", "done", "decider", "integrations"]));
    expect(missing).not.toContain("deadline");
    expect(missing).not.toContain("project");
  });
  it("marks everything missing when the text says nothing useful", () => {
    const { points } = analyzeRequest("hello");
    expect(points.every((p) => p.status === "missing")).toBe(true);
    expect(points).toHaveLength(FIELDS.filter((f) => f.essential).length);
  });
  it("reports the half that is missing when only a domain or photos are covered", () => {
    expect(of("We already have a domain.", "hosting").map((p) => [p.label, p.status])).toEqual([["Domain", "confirmed"], ["Hosting", "missing"]]);
    expect(of("My sister will send the photos.", "content").map((p) => p.status)).toEqual(["confirmed", "missing"]);
  });
  it("lists unclear and missing fields as open decisions, deadline first", () => {
    const decisions = buildDecisions(analyzeRequest("Build a modern website quickly.").points);
    expect(decisions[0].field).toBe("deadline");
    expect(decisions.at(-1)!.field).toBe("design");
  });
});

describe("deadline", () => {
  const status = (t: string) => of(t, "deadline").map((p) => p.status);
  it("confirms an exact date tied to launch", () => {
    for (const t of ["Launch by 15 March 2027.", "It must be live before March 15, 2027.", "Deadline is 2027-03-15.", "Ready by 25/03/2027."])
      expect(status(t), t).toEqual(["confirmed"]);
  });
  it("does not confirm rough, ambiguous, impossible or tentative dates", () => {
    for (const t of ["We need it ASAP.", "Ready by end of March.", "Launch by 03/04/2027.", "Ready by 31 Feb 2027.", "Ideally live by 15 March 2027.", "We need it in 6 weeks.", "Live around 15 March 2027."])
      expect(status(t), t).toEqual(["unclear"]);
  });
  it("ignores dates about the past", () => {
    expect(status("We opened on 12 March 2010.")).toEqual(["missing"]);
  });
  it("turns two different dates into a conflict", () => {
    expect(status("Launch by 1 March 2027. The deadline is 5 March 2027.")).toEqual(["unclear", "unclear"]);
  });
});

describe("budget", () => {
  const status = (t: string) => of(t, "budget").map((p) => p.status);
  it("confirms an amount stated for the project", () => {
    for (const t of ["Our budget is ₹80,000.", "Budget $2,000.", "We can spend Rs. 50,000.", "We have a budget of 2 lakh rupees."])
      expect(status(t), t).toEqual(["confirmed"]);
  });
  it("does not confirm approximate, unlabelled or wordy budgets", () => {
    for (const t of ["Budget is around ₹50,000.", "Budget is 50000.", "Please keep it cheap.", "We have no budget yet.", "I was told ₹20,000."])
      expect(status(t), t).toEqual(["unclear"]);
  });
  it("does not mistake product prices for a budget", () => {
    expect(status("We sell candles starting at ₹500 each.")).toEqual(["missing"]);
  });
});

describe("features, scope and people", () => {
  const find = (t: string, label: string) => analyzeRequest(t).points.find((p) => p.label === label || p.detail === label);
  it("confirms features that are asked for", () => {
    expect(find("Customers should be able to order food.", "Online ordering")?.status).toBe("confirmed");
    expect(find("Features:\n- user login\n- search", "User login")?.status).toBe("confirmed");
  });
  it("keeps the whole list tentative after one hedge", () => {
    const pts = of("Maybe we add a blog, gallery and live chat.", "features");
    expect(pts).toHaveLength(3);
    expect(pts.every((p) => p.status === "unclear")).toBe(true);
  });
  it("treats 'we don't need' as out of scope, across a list", () => {
    const { points } = analyzeRequest("We don't need login, search or payments.");
    expect(points.filter((p) => p.field === "exclusions").map((p) => p.detail)).toEqual(["User login", "Search"]);
    expect(points.find((p) => p.field === "payments")?.detail).toBe("No online payments");
    expect(points.some((p) => p.field === "features" && p.status === "confirmed")).toBe(false);
  });
  it("does not confirm how things work today or what is broken", () => {
    expect(of("Right now customers book by phone.", "features")[0].status).toBe("unclear");
    expect(of("Customers can't book online.", "features")[0].status).toBe("unclear");
  });
  it("does not read 'in order to' as ordering", () => {
    expect(of("In order to grow, we need a site.", "features")[0].status).toBe("missing");
  });
  it("marks a request that contradicts itself as unclear", () => {
    expect(of("We need a blog. We don't want a blog.", "features")[0].status).toBe("unclear");
  });
  it("needs a page count or names, not 'a few pages'", () => {
    expect(of("I need a 5-page website.", "pages")[0].status).toBe("confirmed");
    expect(of("We need home, about and contact pages.", "pages")[0].status).toBe("confirmed");
    expect(of("We need a few pages.", "pages")[0].status).toBe("unclear");
  });
  it("needs one named approver, not a group", () => {
    expect(of("I will approve everything.", "decider")[0].status).toBe("confirmed");
    expect(of("The board will decide.", "decider")[0].status).toBe("unclear");
  });
});

describe("brief", () => {
  it("uses only confirmed points and says To be confirmed for the rest", () => {
    for (const { text } of SAMPLES) {
      const { points } = analyzeRequest(text);
      for (const row of buildBrief(points)) {
        const mine = points.filter((p) => p.field === row.field);
        if (!mine.some((p) => p.status === "confirmed")) expect(row.value).toBe(TBC);
        for (const p of mine.filter((x) => x.status === "unclear" && x.quote)) expect(row.value).not.toContain(p.quote!);
      }
    }
  });
  it("ignores text typed into a point that isn't confirmed", () => {
    const point: Point = { id: "x", field: "budget", label: "Budget", status: "unclear", detail: "₹99,999", note: "", source: "rules" };
    expect(buildBrief([point]).find((r) => r.field === "budget")?.value).toBe(TBC);
    expect(JSON.stringify(buildDeliverables([point]))).not.toContain("99,999");
  });
  it("shows the open half of a partly settled field", () => {
    const row = buildBrief(analyzeRequest("We already have a domain.").points).find((r) => r.field === "hosting")!;
    expect(row.value).toContain("Hosting: To be confirmed");
    expect(row.resolved).toBe(false);
  });
});

describe("reply", () => {
  it("wraps the questions in a message and skips blank ones", () => {
    const text = replyText([{ id: "a", field: "budget", text: "What is the budget?" }, { id: "b", field: "extra", text: " " }], "Hello!");
    expect(text).toBe("Hello!\n\n1. What is the budget?\n\nThank you!");
  });
});

describe("verdict", () => {
  it("gives each key detail one status", () => {
    const of = (t: string) => Object.fromEntries(fieldStatuses(analyzeRequest(t).points).map((f) => [f.field, f.status]));
    const a = of("Build a modern website quickly. We already have a domain.");
    expect(Object.keys(a)).toHaveLength(FIELDS.filter((f) => f.essential).length);
    expect(a).toMatchObject({ project: "confirmed", deadline: "unclear", budget: "missing", hosting: "unclear" });
  });
});

describe("partly settled fields", () => {
  it("keeps the open part visible in the brief and the decisions", () => {
    const { points } = analyzeRequest(SAMPLES.find((s) => s.id === "crm")!.text);
    const rows = buildBrief(points);
    expect(rows.find((r) => r.field === "project")!.value).toBe("CRM (rebuild)\nPlatform: To be confirmed");
    expect(rows.find((r) => r.field === "integrations")!.value).toBe("Excel\nAnything else: To be confirmed");
    expect(buildDecisions(points).map((d) => d.field)).toEqual(expect.arrayContaining(["project", "integrations"]));
  });
});

describe("questions", () => {
  it("always gives 5 to 8, with deadline first and style last", () => {
    const full = "We need a website with home, about and contact pages so that customers can order food and pay by UPI, with WhatsApp updates. Budget is ₹50,000. Live by 15 March 2027. I will approve everything. We will provide the content. We have a domain and hosting. Make it look like example.com. The project is done when a test order arrives by email.";
    for (const text of [...SAMPLES.map((s) => s.text), "hello", full]) {
      const a = analyzeRequest(text);
      const qs = buildQuestions(a.points, a.vague);
      expect(qs.length, text).toBeGreaterThanOrEqual(5);
      expect(qs.length, text).toBeLessThanOrEqual(8);
      const style = qs.findIndex((q) => q.field === "design");
      if (style !== -1) expect(style).toBe(qs.length - 1);
      const deadline = qs.findIndex((q) => q.field === "deadline");
      if (deadline !== -1) expect(deadline).toBe(0);
    }
  });
});

describe("markdown", () => {
  it("includes every section and survives awkward text", () => {
    const a = analyzeRequest("Build a modern site | now\n# not a heading");
    const questions = buildQuestions(a.points, a.vague);
    const md = allToMarkdown(a, { decisions: buildDecisions(a.points), questions, rows: buildBrief(a.points), deliverables: buildDeliverables(a.points) });
    for (const h of ["## Original request", "## Draft brief", "## Deliverables", "## Questions for the client", "### Missing", "## Vague terms", "## Decisions still open"]) expect(md).toContain(h);
    expect(md).toContain("> # not a heading");
    expect(questionsToMarkdown(questions)).toMatch(/^1\. /);
  });
});
