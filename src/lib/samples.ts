import type { Question } from "./engine/types";

export interface Sample { id: string; title: string; text: string }

export const SAMPLES: Sample[] = [
  { id: "vague", title: "Vague one-liner", text: "Build a modern website quickly." },
  {
    id: "bakery", title: "Bakery ordering site",
    text: "Hi! I run a small bakery in Pune and we need a website where customers can order cakes online. We want a home, menu, gallery and contact page. Customers should be able to choose a pickup time and pay by UPI. It should look modern and clean, like something you'd see in a magazine.\n\nMy sister will send the photos. Maybe a blog later. We need it live by 14 February 2027, ready for Valentine's Day. Please keep it cheap.",
  },
  {
    id: "booking", title: "Clinic booking system",
    text: "We are a physiotherapy clinic with 3 therapists. Right now patients call us and we write everything in a diary, so we keep missing calls.\n\nWe need a simple booking system so that patients can book appointments themselves. It must send WhatsApp reminders the day before. Patients should be able to cancel or reschedule. We don't need online payments because patients pay at the desk.\n\nOur budget is ₹80,000. We already have a domain. Ideally it should be ready in 6 weeks. Dr. Mehta will give final approval.",
  },
  {
    id: "crm", title: "CRM rebuild",
    text: "Our sales team hates the current CRM and we want to rebuild it. It should be fast, user-friendly and scalable. The new system must import contacts from Excel and show a dashboard with monthly reports.\n\nIt should also integrate with our accounting software. Not sure if we need a mobile app or just web. The budget is around ₹5 lakh but the board will decide. We need this ASAP, definitely before the end of March. The project is done when all 12 sales staff have moved off the old CRM.",
  },
];

/** Short messages that "Try an example", or an empty box, runs in turn. */
export const GHOSTS = [
  SAMPLES[0].text,
  "Hi! I need an online shop for my bakery. Something clean and modern. Can you finish it soon? Please keep it cheap.",
  "Our clinic needs a booking app. Patients should pay online and get reminders. How much will it cost?",
];

/** A believable reply to the example, so the whole job can be tried without a real client. */
const SAMPLE_ANSWERS: Record<Question["field"], string> = {
  deadline: "14 February 2027", features: "Order cakes online and choose a pickup time", pages: "Home, menu, gallery and contact",
  budget: "₹60,000", project: "A website", payments: "UPI and cards through Razorpay", content: "My sister will send everything by 10 January 2027",
  decider: "I approve everything, usually the same day", done: "When a customer can place and pay for an order", integrations: "Not sure yet, let me check",
  hosting: "We own the domain, please set up hosting", exclusions: "No blog for now", goal: "Take 20 orders a week online instead of by phone",
  audience: "Local customers ordering on their phones", design: "Something like theobroma.in, I like the big photos", extra: "Happy to go with what you suggest",
};
type Answers = Partial<typeof SAMPLE_ANSWERS>;
const CLINIC: Answers = {
  deadline: "15 February 2027", features: "Book, cancel and reschedule appointments", pages: "Home, therapists, booking and contact",
  project: "A web app", payments: "UPI through Razorpay", budget: "₹80,000",
  content: "Our receptionist will send everything by 10 January 2027", done: "When a patient can book without calling us", decider: "Dr. Mehta approves everything",
  exclusions: "No mobile app for now", goal: "Cut missed calls to fewer than 5 a week", audience: "Our patients, mostly on their phones",
  design: "Something like practo.com, I like the clear booking steps",
};
const CRM: Answers = {
  deadline: "31 March 2027", features: "Import contacts from Excel and show monthly reports", pages: "Login, contacts, deals and reports",
  project: "A web app", budget: "₹5,00,000", payments: "No online payments", integrations: "Zoho Books",
  content: "Our sales manager will send everything by 15 January 2027", done: "When all 12 sales staff have moved off the old CRM", decider: "Our sales director approves everything",
  hosting: "We own the domain, please set up hosting", exclusions: "No mobile app for now", goal: "Cut time spent on reports to 1 hour a week", audience: "Our 12 sales staff",
  design: "Something like pipedrive.com, I like the simple deal board",
};
export function sampleReply(questions: Question[], request = "") {
  const answers = { ...SAMPLE_ANSWERS, ...(/\bclinic\b/i.test(request) ? CLINIC : /\bcrm\b/i.test(request) ? CRM : {}) };
  return questions.map((q, i) => `${i + 1}. ${answers[q.field]}`).join("\n");
}
