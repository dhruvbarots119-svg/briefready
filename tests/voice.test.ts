import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { echo, lineId, SPOKEN } from "@/components/voice-lines";
import { findVagueTerms } from "@/lib/engine/vague";

const dir = "src/components";
it("has a voice clip for every line the bot can say", () => {
  for (const id of SPOKEN) expect(existsSync(`public/voice/${id}.mp3`), id).toBe(true);
});
it("speaks every phrase written in a speech bubble", () => {
  const says = readdirSync(dir).flatMap((f) => [...readFileSync(`${dir}/${f}`, "utf8").matchAll(/say: "([^"]+)"/g)].map((m) => m[1]));
  expect(says.length).toBeGreaterThan(8);
  for (const say of says) expect(SPOKEN.has(lineId(say)), say).toBe(true);
});
it("repeats vague words it can pronounce and has a line for the rest", () => {
  for (const text of ["Make it Modern.", "Need it ASAP", "keep it low cost", "a user-friendly, state-of-the-art app as soon as possible"])
    for (const v of findVagueTerms(text)) expect(SPOKEN.has(lineId(echo(v.quote))), v.quote).toBe(true);
  expect(echo("Modern")).toBe("“Modern”?");
  expect(echo("as soon as possible")).toBe("Really?");
});
