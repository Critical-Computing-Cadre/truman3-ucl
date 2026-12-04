/**
 * Splits a reply prompt from study.yaml (`replyNudges.messages`) into its parts for display: the
 * first paragraph is the heading, the last is the closing question, and anything between is the
 * explanation. A one-paragraph message is only a heading.
 */
export function splitNudgeMessage(message: string) {
  const paragraphs = message
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  const heading = paragraphs[0] ?? "";
  const question = paragraphs.length > 1 ? paragraphs[paragraphs.length - 1] : undefined;
  const body = paragraphs.slice(1, question === undefined ? undefined : -1);
  return { heading, body, question };
}
