import { z } from "zod";

const resultSchema = z.object({
  label: z.enum(["sexist", "not_sexist"]),
  score: z.number().min(0).max(1),
  threshold: z.number().min(0).max(1),
  model: z.string().min(1),
  modelVersion: z.string().min(1),
});
const responseSchema = resultSchema.extend({
  requestId: z.string(),
  stimulusId: z.string(),
  status: z.literal("ok"),
});

type Request = { requestId: string; stimulusId: string; text: string };
export type ClassifyReply = (request: Request) => Promise<z.infer<typeof resultSchema>>;

export function createReplyClassifier(url: string, key: string, timeoutMs: number): ClassifyReply {
  const endpoint = new URL(url);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname);
  if (endpoint.protocol !== "https:" && !(local && endpoint.protocol === "http:")) {
    throw new Error("The reply classifier needs HTTPS or a local HTTP endpoint.");
  }
  return async (request) => {
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(request),
    });
    if (!response.ok) throw new Error("Reply classifier request failed.");
    const result = responseSchema.parse(await response.json());
    if (result.requestId !== request.requestId || result.stimulusId !== request.stimulusId) {
      throw new Error("Reply classifier returned a different request.");
    }
    if (result.score >= result.threshold !== (result.label === "sexist")) {
      throw new Error("Reply classifier returned an inconsistent label.");
    }
    return resultSchema.parse(result);
  };
}
