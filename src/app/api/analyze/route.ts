import { rateLimit } from "@/lib/rate-limit";
import { reviewRequest } from "@/lib/review";
import { MAX_REQUEST, requestSchema } from "@/lib/schema";

export const maxDuration = 15;

export async function POST(req: Request) {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const wait = rateLimit(ip);
  if (wait) {
    return Response.json(
      { error: `Too many reviews in a short time. Try again in ${wait} seconds.` },
      { status: 429, headers: { "retry-after": String(wait) } },
    );
  }
  // Generous byte cap: UTF-8 can use several bytes per character, plus JSON escapes.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_REQUEST * 8) {
    return Response.json({ error: "That request is too long." }, { status: 413 });
  }
  const body = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Send the request as text." }, { status: 400 });
  }
  return Response.json(await reviewRequest(parsed.data.request));
}
