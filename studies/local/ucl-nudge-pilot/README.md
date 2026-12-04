# UCL nudge pilot

See the [deployment guide](../../../deploy/ucl/README.md) for the Truman and BERT containers, and the
[walkthrough checklist](../../../deploy/ucl/walkthrough.md) for the team test before recruitment.

This study uses Short Posts, without view counts. Each participant sees the same 30 stimuli in a shuffled order and is assigned to one of eight groups. Seven groups can see a prompt. The baseline group does not see one. The participant can continue after posting replies in six different threads. Replies to a quote and to the original post count toward the same thread.

The classifier checks the submitted draft. A flagged reply opens the prompt over the page, with **Edit** and **Send anyway**; Escape counts as Edit. The research export links the draft, model result, prompt display, edit or post choice, and published reply. If the classifier is unavailable, the site keeps the draft open and asks the participant to retry.

## Prepare the study on UCL infrastructure

1. In the approved UCL workspace, export the **Tweet list** sheet to CSV and make the companion media folder available there.
2. From the Truman 3 root, create a new study folder and validate it.

```sh
python3 studies/local/ucl-nudge-pilot/convert_stimuli.py tweet-list.csv "Stimuli image and video files" /path/to/new-pilot-folder
corepack pnpm study validate /path/to/new-pilot-folder
```

The converter expects 30 different stimulus IDs. It checks the media references before writing the output. It does not copy the screenshots, ratings, stance, or topic columns into the feed. The output can contain more than 30 post records because a quote needs its original post. The original stays off the main feed when shown inside a quote.

3. Review the output against the current workbook. In Truman's server settings, set `REPLY_CLASSIFIER_URL` and `REPLY_CLASSIFIER_KEY` to the private classifier. Use HTTPS for a service on a different host.
4. Replace the development consent page and test ID settings with the approved participant information, consent and Prolific entry settings, and add the Prolific return link as the consent step's `declineRedirect`. The post-task surveys are set under `replyNudges.surveyUrls`: anyone shown a prompt goes to Branch 1; anyone not shown one, including the baseline group, goes to Branch 2. Each link passes the participant's ID as `PROLIFIC_PID`, so the Qualtrics surveys need an embedded data field with that name.
5. Confirm the model and its revision, threshold, baseline scoring policy, and data handling with UCL before launch. Then import the reviewed study folder with `corepack pnpm study import /path/to/new-pilot-folder`.
6. Export from the UCL host to a UCL-approved storage path. The CSV files include draft text and model scores. Keep the exports on UCL infrastructure and confirm the transfer to SharePoint before collecting participant data.

Run the converter tests with `python3 -m unittest discover -s studies/local/ucl-nudge-pilot`. The flow integration test covers reply progress, logging and survey handoff.
