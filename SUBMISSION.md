# BriefReady: Round 2 submission

- **Live app:** https://getbriefready.vercel.app (no sign-in; also at https://briefready-one-psi.vercel.app)
- **Source:** https://github.com/dhruvbarots119-svg/briefready
- **Event:** CodeUnited India 2026, Round 2 (The Build)

## Completed features

1. Paste or dictate a request. Four sample requests (vague one-liner, bakery, clinic booking, CRM rebuild) each run in one click.
2. A finished reply with the questions, ready to copy, send on WhatsApp or hear read aloud.
3. The robot guide says how many of the 14 key details are still open and what to do next.
4. The original request sits beside the review, with cited phrases highlighted.
5. Each highlight links to its point, and each point links back to its phrase.
6. Points are labelled Confirmed, Unclear or Missing, using text, a distinct icon and colour.
7. Vague terms are flagged, each with the reason it is vague.
8. Decisions the request doesn't settle are listed, with why each one matters.
9. The draft brief and deliverables checklist use confirmed points only. The rest reads "To be confirmed".
10. Five to eight client questions, with deadline, scope and budget first and style last.
11. Every section can be edited. Changing a point updates the brief, decisions and questions.
12. **Copy brief**, **Copy questions** and **Copy all as Markdown**.
13. An optional Gemini layer, with a check that every quote appears in the request.
14. Automatic fallback to the rules engine, on the server and in the browser.
15. Paste the client's whole reply and the answers are sorted into the brief, each with its quote. It can be undone.
16. Follow-up messages that ask only what is still open, until everything is confirmed.
17. Projects saved in the browser, so work survives a refresh and a slow client.
18. Save the finished brief as a PDF or send it on WhatsApp.
19. A plain-words summary of what the client is asking for, and a ready-to-quote checklist of seven cards with a progress ring.
20. Slang, common misspellings, common Hinglish and basic Hindi script are understood, and empty or too-short messages are refused with a clear note.
21. Dark mode that follows the device, with a switch.
22. **Copy link** opens a project on another device, with no account and nothing stored on a server.

## Technology and implementation

- **Stack:** Next.js 16 (App Router), React 19, strict TypeScript, Tailwind CSS 4, Zod 4, Vitest 5, Vercel. No database and no accounts.
- **Rules engine:** plain TypeScript functions with no outside calls. The request is split into sentences and clauses with character positions, so quotes are slices of the original. Detectors cover 14 essential fields.
- **Firmness check:** each finding is tested for tentative wording, negatives and descriptions of today's process before it can be Confirmed. Two different dates or budgets become a conflict, marked Unclear.
- **AI layer:** Gemini is called from the server only, with structured JSON output, minimal thinking and a backup call if the first stalls. After 5 seconds the rules result is shown, and late AI findings are added if nothing has been edited. Zod checks the reply. A quote that isn't in the request word for word is dropped and its point becomes Unclear. AI can't confirm deadlines or budgets and can't overrule the rules.
- **Safety:** input limits, a per-address rate limit, and AI text shown as plain text. The app doesn't log request text.
- **Accessibility:** labelled controls, keyboard access, visible focus, status messages for screen readers, reduced-motion support, and text colours checked against WCAG AA contrast.
- **Tests:** run `npm test`. AI behaviour is tested with a stand-in, not the live Gemini service.

**AI use:** built with Claude Code (Claude Opus 5.5 and 5.6). The live app runs the rules engine plus Gemini Flash-Lite, and falls back to the rules alone if Gemini fails. See the [README](README.md#ai-disclosure) for every library and service used.

## Changes from the Round 1 plan

**Finished from the plan:** every Must, Should and Could feature, dark mode, and all three improvements it named: quote checking in code, linked highlights and question ranking.

**Changed**

- **The rules engine always runs.** The plan had one AI call, with rules only as a fallback. Now rules do the main work and Gemini adds to them, so an AI outage can't break the app.
- **Redesigned around one job.** The first version put every field on one long page. It now explains the client's message in plain words, shows a seven-card checklist of what is needed before a price, and keeps the reply to send beside it.

**Added**

- **The client's reply.** Paste it and the answers are sorted into the brief. A follow-up asks only what is still open.
- **Saved projects, Hinglish and basic Hindi script.** The plan left these out of scope. Projects are saved in the browser and can be opened on another device with a link, still with no account or database.

**Tested with freelancers**

- **7 freelancers tried it.** They told us they love it and already use it in their daily work. The plan was 15 to 20 real requests and 5 feedback sessions. The feedback was informal: we have no written-up sessions or count of requests. Dark mode, Hindi script and project links were added after it.

## Team

Zero to One is a solo team. **Dhruv Barot** did the research, product decisions, design direction, review and release. The code was written with Claude Code, as disclosed above.

## Three major improvements for Round 3

1. **Full Hindi and Hinglish, plus screenshots and voice notes.** Go beyond the common Hinglish and basic Hindi handled now: read whole messages the way Indian clients send them, including a screenshot of a chat or a voice note.
2. **Scope-risk score and change log.** Score how risky a request is to price, then compare two versions of it and list what was added, removed or changed.
3. **Client sign-off link.** Share a read-only brief where the client answers the open questions and approves it, so both sides keep one agreed version.
