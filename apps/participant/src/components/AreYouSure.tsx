import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef } from "react";
import type { Written } from "../api.ts";
import { flowQuery, post } from "../api.ts";
import { splitNudgeMessage } from "../reply-nudge.ts";

const DARK = "rounded bg-accent-fill px-3 py-1.5 text-on-accent";
const LIGHT = "rounded border border-stone-400 px-3 py-1.5";

/**
 * A rule asking if someone's sure before what they wrote goes up. Either answer is recorded. The study
 * chooses which button is dark, the one it nudges people toward.
 */
export function AreYouSure({
  asked,
  sending,
  onPost,
  onBack,
}: {
  asked: NonNullable<Written["confirm"]>;
  sending: boolean;
  onPost: () => void;
  onBack: () => void;
}) {
  const flow = useQuery(flowQuery);
  const postDark = flow.data?.sureButton === "postAnyway";
  const replyNudge = asked.rule.startsWith("reply-nudge:");
  useEffect(() => {
    if (replyNudge) {
      void post("/moderation/confirm-shown", { rule: asked.rule }).catch(() => {});
    }
  }, [asked.rule, replyNudge]);
  const goBack = () => {
    post("/moderation/confirm-answered", { rule: asked.rule }).catch(() => {});
    onBack();
  };
  if (replyNudge) {
    return (
      <ReplyNudgePrompt message={asked.message} sending={sending} onEdit={goBack} onSend={onPost} />
    );
  }
  return (
    <section
      role="alert"
      data-testid="are-you-sure"
      className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm"
    >
      {asked.by && <p className="font-semibold">A message from {asked.by}</p>}
      <p className="mt-1 break-words whitespace-pre-wrap">{asked.message}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={sending}
          onClick={goBack}
          className={postDark ? LIGHT : DARK}
        >
          Go back and edit
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={onPost}
          className={postDark ? DARK : LIGHT}
        >
          Post anyway
        </button>
      </div>
    </section>
  );
}

const NUDGE_BUTTON =
  "min-w-32 rounded-md bg-[#2b7a80] px-6 py-3 text-base font-semibold text-[#ffffff] shadow-md hover:bg-[#246a6f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffffff] disabled:opacity-60";

/**
 * The UCL nudge study's prompt (study.yaml `replyNudges`), shown over the page so it stands apart
 * from the feed: a dark panel with a white border, a warning icon, the first paragraph as a bold
 * heading, the explanation, and the closing question in bold. Its colors are fixed hex values
 * because the site's theme swaps "white" and "black" in dark mode. Both buttons look alike so neither choice is pushed. Escape counts as Edit.
 */
function ReplyNudgePrompt({
  message,
  sending,
  onEdit,
  onSend,
}: {
  message: string;
  sending: boolean;
  onEdit: () => void;
  onSend: () => void;
}) {
  const headingId = useId();
  const bodyId = useId();
  const editRef = useRef<HTMLButtonElement>(null);
  const { heading, body: middle, question } = splitNudgeMessage(message);

  // Move the keyboard to the prompt, after the reply box has finished taking it back.
  useEffect(() => {
    const timer = setTimeout(() => editRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, []);
  // Escape counts as Edit wherever the keyboard is.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !sending) onEdit();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sending, onEdit]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.6)] p-4">
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={bodyId}
        data-testid="are-you-sure"
        className="w-full max-w-2xl rounded-xl border-2 border-[#ffffff] bg-[#474747] px-6 py-8 text-center text-[#ffffff] shadow-2xl sm:px-10"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 48 48"
          className="mx-auto mb-4 h-14 w-14 text-[#e3a1a1]"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        >
          <circle cx="24" cy="24" r="21" />
          <line x1="24" y1="13" x2="24" y2="28" />
          <circle cx="24" cy="35" r="1.2" fill="currentColor" />
        </svg>
        <h2 id={headingId} className="text-xl font-bold break-words sm:text-2xl">
          {heading}
        </h2>
        <div id={bodyId} className="mt-4 space-y-4 text-base break-words sm:text-lg">
          {middle.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {question && <p className="font-bold">{question}</p>}
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <button
            ref={editRef}
            type="button"
            disabled={sending}
            onClick={onEdit}
            className={NUDGE_BUTTON}
          >
            Edit
          </button>
          <button type="button" disabled={sending} onClick={onSend} className={NUDGE_BUTTON}>
            Send anyway
          </button>
        </div>
      </section>
    </div>
  );
}
