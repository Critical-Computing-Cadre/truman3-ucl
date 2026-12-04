# UCL nudge study walkthrough

This local test uses Truman 3's Short Posts template. The posts and accounts are made up. Use an unused test ID and reply to a post with the word `pilotcheck` to see the built-in confirmation prompt. Try editing the reply or sending it as written. Use the finish button to check the local survey handoff.

The study has one test arm and no pre-screen. This walkthrough uses a keyword rule. The classifier connection, reply requirement, official arms, stimuli, and survey links are separate work.

From the Truman 3 root:

```sh
corepack pnpm study validate studies/local/ucl-nudge-walkthrough
corepack pnpm study import studies/local/ucl-nudge-walkthrough
corepack pnpm study launch ucl-nudge-walkthrough
```

Use a local development database for these commands.

With the API and participant app running, run `node studies/local/ucl-nudge-walkthrough/smoke.mjs` to check the reply and completion flow.
