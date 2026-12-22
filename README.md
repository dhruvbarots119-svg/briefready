# BriefReady

**Know what to ask your client, before you give a price.**

For freelancers and small agencies. Paste a client's message and get a ready-to-send reply with the questions to ask, plus a draft brief.

- **Live app:** https://getbriefready.vercel.app (no sign-in; also at https://briefready-one-psi.vercel.app)
- **Source:** https://github.com/dhruvbarots119-svg/briefready
- **Round 2 notes:** [SUBMISSION.md](SUBMISSION.md)

Built for CodeUnited India 2026, Round 2 (The Build).

## The problem

Clients send requests like "Build a modern website quickly". Freelancers and small agencies then guess at the scope, price the guess, and argue about it later. The gaps were there on day one, but nobody listed them.

BriefReady lists them. It shows what the client settled, what they half said and what they left out. It then drafts the brief and the questions to send back.

## Who it is for

- **Freelancers** (web designers, developers, video editors, marketers) who get short, vague messages and have to quote a price.
- **Small studios and agencies**, where whoever answers the client needs to ask the same good questions every time.
- **Students and first-time freelancers** who don't yet know what to ask.

## Try it in 30 seconds

1. Open the [live app](https://getbriefready.vercel.app). A small robot says hi.
2. Pick one of the 4 sample requests (one click each), or paste a client's message and select **Get my questions**.
3. One page explains it all: **what your client is asking for** in plain words, a checklist of the seven things you need before giving a price, and a reply to send. Edit any line, then select **Copy message** or **WhatsApp**.
4. When the client replies, paste their whole message. In an example, select **Use a sample reply**. The answers are sorted into the brief.
5. Send the follow-up it writes for anything still open. When everything is confirmed, send the finished brief.

## Features

- **Plain words first.** "They want a website. They hinted at the deadline (“asap”) and the budget (“budget is low”), but didn’t pin them down. They didn’t mention…" No jargon to learn.
- **Ready-to-quote checklist.** Seven cards: when, how much, what, what goes in it, who provides what, who signs off, what it looks like. A ring shows how close you are to giving a price.
- **A finished reply.** The questions come wrapped in a short message, ready to paste. It can be read aloud, and you can dictate the client's message in browsers that support it. Where a browser can't, the app points to the device's own dictation.
- **Paste the reply, get the brief.** Answers can be numbered, one per line or ordinary sentences. An answer such as "not sure yet" or "around ₹50,000" stays Unclear, and anything that can't be placed is shown to you. One click undoes it.
- **Follow-ups that shrink.** Each round asks only what is still open.
- **Always a next step.** The robot says what is missing and what to do now: send, wait, follow up or share the brief.
- **Saved projects.** Clients can take days to reply, so each project is saved in the browser and survives a refresh. Deleting one can be undone.
- **Carry on from another device.** **Copy link** packs the whole project into a link. Open it on a phone or another computer to continue there. The project sits after the `#`, which browsers never send to a server. Anyone with the link can read it.
- **Dark mode.** It follows the device, and one button switches it. PDFs always print light.
- **Original beside the review.** Cited phrases are highlighted in the request, and each links to its point and back.
- **Confirmed, Unclear and Missing points.** Confirmed and Unclear points found by the rules cite the exact words from the request.
- **Vague terms.** Words such as "modern", "clean", "ASAP", "cheap", slang such as "sexy" (even misspelt) and common Hinglish such as "jaldi" are flagged, each with the reason it is vague.
- **Basic Hindi.** In Hindi script, the project type, budget, date, audience, payments and common features are read, and vague words flagged. Questions and labels stay in English.
- **Open decisions.** Pages, features, content owner, deadline, budget, design references, hosting and domain, payments, definition of done, decision-maker and third-party systems, plus project type, goal and audience.
- **Draft brief and deliverables checklist.** Built from confirmed points only. Everything else reads "To be confirmed". Copy it, send it on WhatsApp or save it as a PDF.
- **5 to 8 client questions.** Deadline, scope and budget come first. Style comes last.
- **Inline editing.** Points, reasons, brief, deliverables and questions are all editable. **Edit message** loads the request back into the box.
- **A robot that reacts.** It watches you type, raises an eyebrow at vague words, shows that it is thinking while it works and celebrates when the questions are ready. Its voice can be turned off, and it stays still if the device asks for reduced motion.
- **No empty or junk runs.** An empty box or a two-word message gets a clear note instead of a made-up review.
- **Cautious by design.** "Maybe a blog" is Unclear. "We don't need login" goes to Out of scope. "03/04/2027" is Unclear because it reads two ways. "Around ₹50,000" is not treated as an agreed budget.

## How it works

```mermaid
flowchart TD
    A[Client request] --> B[Validate with Zod]
    B --> C[Rules engine<br/>clauses, vague terms, detectors]
    C --> D{GEMINI_API_KEY set?}
    D -- No --> H[Points with exact quotes]
    D -- Yes --> E[Gemini, backup call if it stalls]
    E -- Error, slow or wrong shape --> H
    E -- Valid reply --> F{Is each quote in the<br/>request word for word?}
    F -- Yes --> H
    F -- No --> G[Downgrade to Unclear]
    G --> H
    H --> I[Brief, checklist, decisions, questions]
    I --> J[Client's reply]
    J --> K[Match answers to the questions asked]
    K --> H
```

**The rules engine always runs.** It splits the request into clauses and keeps character positions, so each quote is a real slice of the original text. Each clause is checked for tentative wording ("maybe", "ideally"), negatives ("we don't need") and descriptions of how things work today.

**Gemini is optional.** It can add points the rules missed. It can't overrule the rules, and it can't confirm a deadline or a budget. The brief uses the client's quoted words, never the AI's paraphrase.

**A slow Gemini doesn't hold anyone up.** If a call stalls for 1.8 seconds, a second starts beside it and the first good answer wins. After 5 seconds the page shows the rules result. If Gemini answers later, its findings are added, unless the project has been edited by then.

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
| Instrument Sans and Geist Mono (SIL Open Font License), through `next/font` | Typefaces, served from the app itself |
| Canvas 2D, Web Audio, Web Speech and Clipboard browser APIs | Robot, planes and pointer, sound effects, dictation and reading aloud, copying |
| Gemini API (`gemini-flash-lite-latest`, called over REST, no SDK) | Extra extraction |
| Kokoro-82M, through `kokoro-js` (Apache 2.0) | Generated the robot's voice clips before release. It isn't part of the app. |
| Vercel | Hosting |

There is no database and there are no accounts. Projects are kept in the browser's local storage.

## AI disclosure

- **Building it:** the code, tests, interface text and documentation were written with **Claude Code** (Claude Opus 5.5 and 5.6) during the build window, working from the author's product specification.
- **The robot's voice:** the short clips in `public/voice/` were made once, offline, with the open **Kokoro-82M** speech model (`kokoro-js`, Apache-2.0), and each clip was checked by transcribing it with **Whisper** (`Xenova/whisper-base.en` via `@huggingface/transformers`). Neither runs in the app.
- **Running it:** AI is used only if `GEMINI_API_KEY` is set. The live app has a key set and uses Gemini Flash-Lite with minimal thinking, which usually answers in 2 to 3 seconds, about as long as the loading screen. If Gemini is slow, busy or wrong, the rules result is shown instead. The footer says which was used.

## Privacy and limits

- The server doesn't save or log requests. Projects are stored only in the browser you use, so clearing its data deletes them and they don't follow you to another device. If a Gemini key is set, the request text is sent to Google's Gemini API.
- Requests are limited to 5,000 characters and 20 reviews a minute per IP address. The rate limit is held in memory on each server instance, so it deters abuse but isn't a hard cap.
- The rules are written for English and read common phrasings. Unusual wording can be missed, so check the draft before you send it.
- **Speak** uses the browser's own speech recognition. Some browsers, including Chrome, send the audio to their maker to turn it into text.
- The latest 40 projects are kept. Running another example replaces the last one.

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

The tests cover vague-term detection, word-for-word quotes, missing fields, dates and budgets, tentative and negative wording, the confirmed-only brief, question order and count, the AI quote check, fallback for six kinds of AI failure, the backup AI call, unusual wording, Hindi script, project links, input validation, the rate limit, sorting client replies and loading saved projects. AI tests use a stand-in for Gemini and make no network calls.

## Project layout

```
src/app/               page and /api/analyze route
src/components/        interface
src/lib/engine/        rules engine, plain summary, reply sorting, brief, questions and Markdown
src/lib/projects.ts    projects saved in the browser
src/lib/ai/            Gemini call and the quote check
src/lib/review.ts      rules first, then AI, with fallback
tests/                 Vitest tests
```

## License

MIT. See [LICENSE](LICENSE).
