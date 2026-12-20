/** Every line the bot can say. Each has a clip in public/voice, named by its id. */
export const PHRASES = ["hii", "hey", "aww", "uh-oh", "easy", "yay", "got-it", "all-done", "copied", "really", "sorry"];
/** Vague words it repeats back. Longer ones don't fit the bubble, so those get "Really?". */
const WORDS = (
  "modern simple basic clean minimal minimalist asap urgent urgently immediately quick quickly soon fast speedy rapidly " +
  "cheap cheaply affordable inexpensive low-cost low-budget tight-budget small-budget reasonable intuitive " +
  "professional premium high-quality top-notch world-class classy elegant beautiful attractive nice nicer stunning sleek stylish cool trendy pretty appealing " +
  "unique innovative creative advanced smart scalable robust seamless seamlessly flexible powerful efficient secure safe " +
  "engaging interactive dynamic a-few some several various lots-of etc and-so-on and-more the-usual whatever improve better optimised optimized enhance enhanced"
).split(" ");
export const SPOKEN = new Set([...PHRASES, ...WORDS]);

export const lineId = (text: string) => text.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
/** What the bot says when it spots a vague word: the word itself if it can pronounce it. */
export const echo = (word: string) => (SPOKEN.has(lineId(word)) ? `“${word}”?` : "Really?");
