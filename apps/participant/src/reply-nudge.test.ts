import { describe, expect, it } from "vitest";
import { splitNudgeMessage } from "./reply-nudge.ts";

describe("splitNudgeMessage", () => {
  it("makes the first paragraph the heading and the last the question", () => {
    const message =
      "Your comment may be considered offensive or inappropriate.\n\nThis post could hurt someone else.\n\nWould you like to revise your message or send anyway?";
    expect(splitNudgeMessage(message)).toEqual({
      heading: "Your comment may be considered offensive or inappropriate.",
      body: ["This post could hurt someone else."],
      question: "Would you like to revise your message or send anyway?",
    });
  });

  it("handles the generic prompt, which has no explanation", () => {
    expect(splitNudgeMessage("Heading.\n\nQuestion?")).toEqual({
      heading: "Heading.",
      body: [],
      question: "Question?",
    });
  });

  it("treats a single paragraph as the heading, and tolerates extra blank lines", () => {
    expect(splitNudgeMessage("  Only this.  \n\n\n")).toEqual({
      heading: "Only this.",
      body: [],
      question: undefined,
    });
  });
});
