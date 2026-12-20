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

/** Short messages that type themselves in the empty box. Submitting an empty box runs the one on show. */
export const GHOSTS = [
  SAMPLES[0].text,
  "Hi! I need an online shop for my bakery. Something clean and modern. Can you finish it soon? Please keep it cheap.",
  "Our clinic needs a booking app. Patients should pay online and get reminders. How much will it cost?",
];
