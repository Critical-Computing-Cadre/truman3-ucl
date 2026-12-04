# Run the UCL nudge pilot

This stack runs the Truman participant and admin sites, the Truman API, and the BERT classifier.
Only the web container publishes a port, on the host's loopback address. Truman and the classifier
share a network namespace so the classifier listens on loopback only. It downloads the selected
model on first start and keeps the weights in its own Docker volume.

## Test on your computer

From the Truman 3 root, with Docker running:

```sh
docker compose --env-file deploy/ucl/smoke.env -p truman3-ucl-smoke \
  -f compose.ucl.yaml -f deploy/ucl/compose.smoke.yaml up -d --build --wait --wait-timeout 420
curl --fail http://localhost:15190/api/health/ready
```

Open [the participant site](http://localhost:15190/) or [the admin site](http://localhost:15190/admin/).
The database is empty on first start. To try the feed, import and launch the included
[three-post walkthrough](../../studies/local/ucl-nudge-walkthrough/README.md):

```sh
docker compose --env-file deploy/ucl/smoke.env -p truman3-ucl-smoke \
  -f compose.ucl.yaml -f deploy/ucl/compose.smoke.yaml run --rm --no-deps \
  -v "$PWD/studies/local/ucl-nudge-walkthrough:/study:ro" \
  api node apps/cli/src/main.ts import /study
docker compose --env-file deploy/ucl/smoke.env -p truman3-ucl-smoke \
  -f compose.ucl.yaml -f deploy/ucl/compose.smoke.yaml exec api \
  node apps/cli/src/main.ts launch ucl-nudge-walkthrough
```

Open [the test study](http://localhost:15190/join/ucl-nudge-walkthrough?TEST_ID=SMOKE-1).
This short study uses a keyword prompt. The test stack also starts the real TUM model with
a test threshold of 0.5. To check the model directly, run the following from inside the stack:

```sh
docker compose --env-file deploy/ucl/smoke.env -p truman3-ucl-smoke \
  -f compose.ucl.yaml -f deploy/ucl/compose.smoke.yaml exec -T api node --input-type=module - <<'JS'
const response = await fetch(process.env.REPLY_CLASSIFIER_URL, {
  method: "POST",
  headers: {
    authorization: `Bearer ${process.env.REPLY_CLASSIFIER_KEY}`,
    "content-type": "application/json",
  },
  body: JSON.stringify({
    requestId: "smoke",
    stimulusId: "synthetic",
    text: "The post makes an interesting point.",
  }),
});
if (!response.ok) throw new Error(`Classifier returned ${response.status}`);
console.log(await response.json());
JS
```

Use only synthetic material with this local database and storage. To stop the stack, run the same
Compose command with `down` in place of `up -d --build --wait --wait-timeout 420`.

## Set up on UCL infrastructure

1. Confirm the host, HTTPS address, PostgreSQL database, and object storage with UCL. Create
   the database owner and app credentials as described in [Two database logins](../../docs/guides/deploying.md#two-database-logins).
   The owner connection is only for migrations. The app connection must use `truman_app`.
2. Copy `deploy/ucl/ucl.env.example` to `.env.ucl` with mode `0600`. Fill it in on the UCL host.
   Set the exact model revision, positive label, and threshold agreed by the study team.
   The API and model share `UCL_CLASSIFIER_KEY`. The deployment uses the model weights by reference,
   so check the model license and allow the host to fetch the approved revision or provide a
   UCL-managed cache.
3. Route the UCL HTTPS site to `127.0.0.1:15190` or the port you set. Preserve the original host and
   request path, pass the client address through the trusted proxy, and keep query strings out of
   access logs. The admin site is at `/admin/`. Use UCL's approved storage and access rules.
   The browser media URL must serve the study assets while keeping participant uploads private.
4. Start the app and check readiness:

```sh
docker compose --env-file .env.ucl -f compose.ucl.yaml up -d --build --wait --wait-timeout 420
curl --fail http://127.0.0.1:15190/api/health/ready
```

5. Set up the research team once from a private terminal:

```sh
docker compose --env-file .env.ucl -f compose.ucl.yaml exec api \
  node apps/cli/src/admin.ts setup "UCL Nudge Study" ucl "researcher@example.org" "Researcher Name"
```

Replace the example name and email. Share the generated password privately.
6. Prepare and review the official study folder on the UCL host. Follow the
[study instructions](../../studies/local/ucl-nudge-pilot/README.md) for the converter, consent,
Prolific entry, and survey routes. Import saves a draft version. It does not open recruitment.

```sh
STUDY_FOLDER=/path/to/reviewed/pilot-folder
docker compose --env-file .env.ucl -f compose.ucl.yaml run --rm --no-deps -v "$STUDY_FOLDER:/study:ro" \
  api node apps/cli/src/main.ts validate /study
docker compose --env-file .env.ucl -f compose.ucl.yaml run --rm --no-deps -v "$STUDY_FOLDER:/study:ro" \
  api node apps/cli/src/main.ts import /study
```

7. Run the [walkthrough](walkthrough.md) on an isolated copy before launching recruitment.
   Confirm the data export and withdrawal procedure with UCL. Keep study data and exports on the
   approved UCL systems.

To export from the UCL host, use an existing, restricted directory that your account can write
to. Copy the files directly from UCL to the approved SharePoint destination.

```sh
EXPORT_FOLDER=/path/to/restricted/ucl/export
docker compose --env-file .env.ucl -f compose.ucl.yaml run --rm --no-deps \
  --user "$(id -u):$(id -g)" -v "$EXPORT_FOLDER:/exports" \
  api node apps/cli/src/main.ts export ucl-nudge-pilot /exports
```

The model service reuses the classifier from the original study branch. This stack does not
train a model or set the study's final decision threshold.
