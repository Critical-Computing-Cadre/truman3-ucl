import { createHash } from "node:crypto";
import { eventPayloadSchemas } from "@truman3/core";
import { type Database, recordEvent, schema, type Transaction } from "@truman3/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { ParticipantContext } from "../participants/session.ts";
import type { ClassifyReply } from "./reply-classifier.ts";

const PREFIX = "reply-nudge:";
type Store = Database | Transaction;

export const nudgeRule = (draftId: string) => PREFIX + draftId;
export const isNudgeRule = (rule?: string) => rule?.startsWith(PREFIX) ?? false;

function eventKey(kind: string, actorId: string, draftId: string) {
  const hex = createHash("sha256").update(`${kind}:${actorId}:${draftId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function scope(context: ParticipantContext, occurredAt: Date) {
  return {
    worldId: context.worldId,
    studyVersionId: context.studyVersionId,
    participantId: context.participantId,
    conditionId: context.conditionId,
    actorId: context.actorId,
    occurredAt,
  };
}

export async function readNudgeDraft(store: Store, context: ParticipantContext, rule: string) {
  if (!isNudgeRule(rule)) return null;
  const draftId = rule.slice(PREFIX.length);
  if (!z.uuid().safeParse(draftId).success) return null;
  const [row] = await store
    .select({ payload: schema.events.payload, target: schema.events.targetContentId })
    .from(schema.events)
    .where(
      and(
        eq(schema.events.worldId, context.worldId),
        eq(schema.events.actorId, context.actorId),
        eq(schema.events.conditionId, context.conditionId),
        eq(schema.events.type, "nudge.reply_checked"),
        eq(schema.events.clientEventId, eventKey("check", context.actorId, draftId)),
      ),
    );
  return row
    ? { target: row.target, ...eventPayloadSchemas["nudge.reply_checked"].parse(row.payload) }
    : null;
}

export async function checkReply(
  db: Database,
  context: ParticipantContext,
  classify: ClassifyReply | undefined,
  draft: { id: string; target: string; stimulusId: string; text: string },
  now: Date,
) {
  const settings = context.settings.replyNudges;
  const message = settings?.messages[context.conditionKey];
  if (!settings || message === undefined) throw new Error("The reply nudge condition is missing.");
  const rule = nudgeRule(draft.id);
  const saved = await readNudgeDraft(db, context, rule);
  if (saved) return saved;

  const shouldClassify = message !== null || settings.classifyBaseline;
  if (shouldClassify && !classify) throw new Error("No reply classifier is configured.");
  const prediction =
    shouldClassify && classify
      ? await classify({ requestId: draft.id, stimulusId: draft.stimulusId, text: draft.text })
      : { label: "skipped" as const };
  const payload = {
    draftId: draft.id,
    stimulusId: draft.stimulusId,
    text: draft.text,
    prompted: message !== null && prediction.label === "sexist",
    ...prediction,
  };
  const recorded = await recordEvent(db, {
    ...scope(context, now),
    clientEventId: eventKey("check", context.actorId, draft.id),
    targetContentId: draft.target,
    source: "system",
    type: "nudge.reply_checked",
    payload,
  });
  return recorded ? { target: draft.target, ...payload } : await readNudgeDraft(db, context, rule);
}

export async function recordNudgeShown(
  store: Store,
  context: ParticipantContext,
  draft: NonNullable<Awaited<ReturnType<typeof readNudgeDraft>>>,
  now: Date,
) {
  await recordEvent(store, {
    ...scope(context, now),
    clientEventId: eventKey("shown", context.actorId, draft.draftId),
    targetContentId: draft.target,
    source: "participant",
    type: "nudge.shown",
    payload: { draftId: draft.draftId },
  });
}
