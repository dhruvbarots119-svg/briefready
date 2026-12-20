import type { FieldId } from "./types";

export interface FieldConfig {
  id: FieldId;
  label: string;
  /** Why leaving this open is a problem. */
  why: string;
  /** Shown as a Missing point if the request says nothing about it. */
  essential: boolean;
  /** Question when nothing was said. */
  ask: string;
  /** Question when something was said but it is not settled. */
  clarify: (quote: string) => string;
}

/** Ordered as a brief reads. Question order is set separately below. */
export const FIELDS: FieldConfig[] = [
  {
    id: "project", label: "Project type", essential: true,
    why: "A website, a web app and a mobile app differ in cost, skills and timeline.",
    ask: "What are we building: a website, a web app, a mobile app or something else?",
    clarify: (q) => `You mentioned “${q}”. Is this a website, a web app or a mobile app?`,
  },
  {
    id: "goal", label: "Goal", essential: true,
    why: "Without a goal there is no way to decide which features matter most.",
    ask: "What should this project change for your business, and how would you measure it?",
    clarify: (q) => `You said “${q}”. What result would show that this has worked?`,
  },
  {
    id: "audience", label: "Audience", essential: true,
    why: "Content, language and device choices all depend on who will use it.",
    ask: "Who will mainly use this, and what do they come to do?",
    clarify: (q) => `You mentioned “${q}”. Which group matters most, and what do they come to do?`,
  },
  {
    id: "pages", label: "Pages", essential: true,
    why: "The page count drives design, writing and build time.",
    ask: "Which pages do you need? Please list each one by name.",
    clarify: (q) => `You said “${q}”. Can you list each page by name?`,
  },
  {
    id: "features", label: "Features", essential: true,
    why: "Features are usually the largest part of the cost and the main source of disputes.",
    ask: "What must people be able to do with it on launch day? Please list each action.",
    clarify: (q) => `You mentioned “${q}”. Is that needed at launch, and what exactly should it do?`,
  },
  {
    id: "exclusions", label: "Out of scope", essential: false,
    why: "Agreed exclusions stop extra work from creeping in.",
    ask: "Is anything definitely not part of this project?",
    clarify: (q) => `You said “${q}”. Is that in or out of this project?`,
  },
  {
    id: "payments", label: "Payments", essential: true,
    why: "Taking money online adds a provider account, fees, testing and refund rules.",
    ask: "Will people pay online? If so, by which methods and through which provider?",
    clarify: (q) => `You mentioned “${q}”. Which payment methods and provider should we use?`,
  },
  {
    id: "integrations", label: "Third-party systems", essential: true,
    why: "Each outside system needs access, has limits and can delay launch.",
    ask: "Does this need to connect to any tools you already use, such as WhatsApp, accounting or a calendar?",
    clarify: (q) => `You mentioned “${q}”. Which system exactly, and what should pass between the two?`,
  },
  {
    id: "content", label: "Content owner", essential: true,
    why: "Late text and photos are a common reason projects slip.",
    ask: "Who will supply the text, photos and logo, and by what date?",
    clarify: (q) => `You said “${q}”. Who will supply the final text, photos and logo, and by when?`,
  },
  {
    id: "design", label: "Design references", essential: true,
    why: "Style words mean different things to different people. Examples do not.",
    ask: "Can you share two or three sites you like, and say what you like about each?",
    clarify: (q) => `When you say “${q}”, which two or three sites show what you mean, and what do you like about each?`,
  },
  {
    id: "hosting", label: "Hosting and domain", essential: true,
    why: "Someone has to own the accounts and pay for them after launch.",
    ask: "Do you already have a domain and hosting? Who holds the logins?",
    clarify: (q) => `You mentioned “${q}”. Who owns the domain and hosting accounts, and who pays the renewals?`,
  },
  {
    id: "deadline", label: "Deadline", essential: true,
    why: "Without a calendar date, the work cannot be planned or put in order.",
    ask: "What date must this be live, and is anything tied to that date?",
    clarify: (q) => `You said “${q}”. What exact calendar date must this be live?`,
  },
  {
    id: "budget", label: "Budget", essential: true,
    why: "The budget decides how much of the scope is realistic.",
    ask: "What budget have you set aside, and is it a fixed limit?",
    clarify: (q) => `You said “${q}”. What is the most you can spend, and does it include running costs?`,
  },
  {
    id: "done", label: "Definition of done", essential: true,
    why: "Without an agreed finish line, revisions never end.",
    ask: "What must be true for you to call this project finished?",
    clarify: (q) => `You said “${q}”. How will we check that, so we both agree the project is finished?`,
  },
  {
    id: "decider", label: "Decision-maker", essential: true,
    why: "One named person avoids conflicting feedback and stalled approvals.",
    ask: "Who gives the final approval, and how quickly can they reply?",
    clarify: (q) => `You said “${q}”. Which one person gives the final approval?`,
  },
];

export const FIELD: Record<FieldId, FieldConfig> = Object.fromEntries(
  FIELDS.map((f) => [f.id, f]),
) as Record<FieldId, FieldConfig>;

/** Deadline, scope and budget first. Style always last. */
export const QUESTION_ORDER: FieldId[] = [
  "deadline", "features", "pages", "budget", "project", "payments", "content",
  "decider", "done", "integrations", "hosting", "exclusions", "goal", "audience", "design",
];
