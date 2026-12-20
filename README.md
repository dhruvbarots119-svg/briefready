# BriefReady

**Find out what your client forgot to tell you, before you quote a price.**

For freelancers and small agencies. Paste a client's message and get the missing details, a draft brief and the questions to send back.

- **Live app:** https://briefready-one-psi.vercel.app (no sign-in)
- **Source:** https://github.com/dhruvbarots119-svg/briefready
- **Round 2 notes:** [SUBMISSION.md](SUBMISSION.md)

Built for CodeUnited India 2026, Round 2 (The Build).

## The problem

Clients send requests like "Build a modern website quickly". Freelancers and small agencies then guess at the scope, price the guess, and argue about it later. The gaps were there on day one, but nobody listed them.

BriefReady lists them. It shows what the client settled, what they half said and what they left out. It then drafts the brief and the questions to send back.

## Try it in 30 seconds

1. Open the [live app](https://briefready-one-psi.vercel.app). An example review is already on the page.
2. Select a sample, or paste a client's message and select **Find the gaps**.
3. Read the verdict. It shows how many of the 14 key details are still open. Select any detail to see why.
4. Under **Review**, select **Answer** on a point and type what the client told you. The brief and questions update.
5. Open **Brief** or **Questions** and copy what you need, or use **Copy all as Markdown**.

## Features

- **A plain verdict.** "Not ready to quote", with each of the 14 key details marked confirmed, unclear or missing.
- **Original beside the review.** Cited phrases are highlighted in the request, and each links to its point and back.
- **Confirmed, Unclear and Missing points.** Confirmed and Unclear points found by the rules cite the exact words from the request.
- **Vague terms.** Words such as "modern", "clean", "ASAP" and "cheap" are flagged, each with the reason it is vague.
- **Open decisions.** Pages, features, content owner, deadline, budget, design references, hosting and domain, payments, definition of done, decision-maker and third-party systems, plus project type, goal and audience.
- **Draft brief and deliverables checklist.** Built from confirmed points only. Everything else reads "To be confirmed".
- **5 to 8 client questions.** Deadline, scope and budget come first. Style comes last.
- **Inline editing.** Points, reasons, brief, deliverables and questions are all editable. **Edit** beside the original loads it back into the form.
- **Cautious by design.** "Maybe a blog" is Unclear. "We don't need login" goes to Out of scope. "03/04/2027" is Unclear because it reads two ways. "Around ₹50,000" is not treated as an agreed budget.

## How it works

```mermaid
flowchart TD
    A[Client request] --> B[Validate with Zod]
    B --> C[Rules engine<br/>clauses, vague terms, detectors]
    C --> D{GEMINI_API_KEY set?}
    D -- No --> H[Points with exact quotes]
    D -- Yes --> E[Gemini, 8 second limit]
    E -- Error, slow or wrong shape --> H
    E -- Valid reply --> F{Is each quote in the<br/>request word for word?}
    F -- Yes --> H
    F -- No --> G[Downgrade to Unclear]
    G --> H
    H --> I[Brief, checklist, decisions, questions]
```

**The rules engine always runs.** It splits the request into clauses and keeps character positions, so each quote is a real slice of the original text. Each clause is checked for tentative wording ("maybe", "ideally"), negatives ("we don't need") and descriptions of how things work today.

**Gemini is optional.** It can add points the rules missed. It can't overrule the rules, and it can't confirm a deadline or a budget. The brief uses the client's quoted words, never the AI's paraphrase.

**The app keeps working when things fail.** If the API is down, slow or rate limited, the same rules engine runs in the browser.

## Tech stack

| Part | Used for |
| --- | --- |
| Next.js 16 (App Router), React 19 | Page and API route |
| TypeScript (strict) | All code |
| Tailwind CSS 4 | Styling |
| Zod 4 | Checking input, API responses and AI output |
| Vitest 5 | Tests |
| ESLint with `eslint-config-next` | Linting |
| Geist (SIL Open Font License), through `next/font` | Typeface, served from the app itself |
| Gemini API (optional, called over REST, no SDK) | Extra extraction |
| Vercel | Hosting |

There is no database and there are no accounts.

## AI disclosure

- **Building it:** the code, tests, interface text and documentation were written with **Claude Code** (Claude Opus 5.5) during the build window, working from the author's product specification.
- **Running it:** AI is used only if `GEMINI_API_KEY` is set. The live app currently runs **without** a key, so its results come from the rules engine. The footer says which was used.

## Privacy and limits

- Requests aren't saved or logged by the app. If a Gemini key is set, the request text is sent to Google's Gemini API.
- Requests are limited to 5,000 characters and 20 reviews a minute per IP address. The rate limit is held in memory on each server instance, so it deters abuse but isn't a hard cap.
- The rules are written for English and read common phrasings. Unusual wording can be missed, so check the draft before you send it.
- Edits are lost when the page is refreshed.

## Run it yourself

You need Node.js 22 or later.

```bash
git clone https://github.com/dhruvbarots119-svg/briefready.git
cd briefready
npm install
npm run dev
```

Open http://localhost:3000. No configuration is needed.

To turn on the optional AI layer, copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`. `GEMINI_MODEL` is optional.

## Tests

```bash
npm run lint
npm test
npm run build
```

The tests cover vague-term detection, word-for-word quotes, missing fields, dates and budgets, tentative and negative wording, the confirmed-only brief, question order and count, the AI quote check, fallback for six kinds of AI failure, input validation and the rate limit. AI tests use a stand-in for Gemini and make no network calls.

## Project layout

```
src/app/               page and /api/analyze route
src/components/        interface
src/lib/engine/        rules engine, brief, questions and Markdown
src/lib/ai/            Gemini call and the quote check
src/lib/review.ts      rules first, then AI, with fallback
tests/                 Vitest tests
```
