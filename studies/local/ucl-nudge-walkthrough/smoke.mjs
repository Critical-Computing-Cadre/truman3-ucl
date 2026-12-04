import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const api = "http://localhost:5180/api";
const action = () => ({ clientEventId: randomUUID(), occurredAt: new Date().toISOString() });
let cookie = "";

async function request(path, body) {
  const response = await fetch(api + path, {
    method: body ? "POST" : "GET",
    headers: { cookie, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  assert.ok(response.ok, `${path} returned ${response.status}: ${JSON.stringify(result)}`);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) {
    cookie = cookies.map((line) => line.split(";")[0]).join("; ");
  }
  return result;
}

await request("/health/ready");
await request("/studies/ucl-nudge-walkthrough/enter", { externalId: `SMOKE-${randomUUID()}` });
assert.ok(cookie);

const account = await request("/me/flow");
assert.equal(account.step, "account");
assert.equal(account.layout, "short-posts");
await request("/me/flow/advance", { ...action(), position: account.position });
const feedStep = await request("/me/flow");
assert.equal(feedStep.step, "feed");

const { posts } = await request("/feed");
assert.equal(posts.length, 3);
const path = `/content/${posts[0].id}/comments`;
const comment = (body, confirmedRule) => request(path, { ...action(), body, confirmedRule });
const revised = "A short book would be a good choice.";
const original = "pilotcheck send as written";

const draft = await comment("pilotcheck original draft");
assert.equal(draft.confirm.rule, "walkthrough-confirm");
assert.equal(draft.id, undefined);
assert.ok((await comment(revised)).id);

const confirmation = await comment(original);
assert.ok((await comment(original, confirmation.confirm.rule)).id);

await request("/me/flow/advance", { ...action(), position: feedStep.position });
const handoff = await request("/me/flow");
assert.equal(handoff.step, "page");
assert.match(handoff.pageText, /End of the development walkthrough/);
await request("/me/flow/advance", { ...action(), position: handoff.position });
const exit = await request("/me/flow");
assert.equal(exit.step, "exit");
assert.equal(
  (await request("/me/flow/advance", { ...action(), position: exit.position })).finished,
  true,
);

console.log(
  "Passed: Short Posts, pre-post confirmation, revised and unchanged replies, and local handoff.",
);
