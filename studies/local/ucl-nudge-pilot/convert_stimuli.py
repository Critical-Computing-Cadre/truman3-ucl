"""Build a Truman 3 study folder from a UCL-hosted export of the stimuli sheet."""

import argparse
import csv
import json
import re
import shutil
from pathlib import Path


TEMPLATE = Path(__file__).resolve().parent
ACTOR_FIELDS = {
    "seed": "Seed tweet",
    "quote": "Quote tweet",
    "first": "First reply",
    "second": "Second reply",
}
PICTURES = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
VIDEO = {".mp4"}
SEED_IMAGE = "Image posted with seed tweet filename"
SEED_VIDEO = "Video posted with seed tweet filename"


def read_rows(source, expected_count):
    with source.open(newline="", encoding="utf-8-sig") as stream:
        reader = csv.DictReader(stream)
        required = {"Stimuli ID", SEED_IMAGE, SEED_VIDEO}
        for label in ACTOR_FIELDS.values():
            required |= {f"{label} {field}" for field in ("text", "username", "handle", "account display photo filename")}
        if not required <= {column.strip() for column in reader.fieldnames or []}:
            raise ValueError("The CSV is missing columns from the stage-two pilot workbook.")
        rows = [{str(key).strip(): (value or "").strip() for key, value in row.items() if key} for row in reader]
    rows = [row for row in rows if row["Stimuli ID"]]
    ids = [row["Stimuli ID"] for row in rows]
    if len(set(ids)) != len(ids):
        raise ValueError("Duplicate stimulus ID in the workbook.")
    if any(not re.fullmatch(r"[0-9]+", value) for value in ids):
        raise ValueError("Stimulus IDs must be numeric.")
    if len(rows) != expected_count:
        raise ValueError(f"Expected {expected_count} stimuli and found {len(rows)}.")
    return rows


def convert_stimuli(source, media_root, output, expected_count=30):
    rows = read_rows(source, expected_count)
    if not media_root.is_dir():
        raise ValueError("The media directory does not exist.")
    if output.exists():
        raise ValueError("Choose a new output folder.")
    files = [file for file in media_root.rglob("*") if file.is_file() and not file.is_symlink()]
    assets = {}
    actors = {}
    posts = []
    comments = []

    def asset(value, folder, extensions, stimulus_id):
        if not value:
            return ""
        if Path(value).name != value or "\\" in value:
            raise ValueError(f"Stimulus {stimulus_id}: media reference must be a filename.")
        name = value.casefold()
        matches = [file for file in files if file.suffix.casefold() in extensions and
                   (file.name.casefold() == name or (not Path(value).suffix and file.stem.casefold() == name))]
        if len(matches) != 1:
            raise ValueError(f"Stimulus {stimulus_id}: expected one media file for {value!r}, found {len(matches)}.")
        match = matches[0]
        target = Path("media") / folder / match.name
        if target in assets and assets[target] != match:
            raise ValueError(f"More than one source file would be copied to {target}.")
        assets[target] = match
        return match.name

    def actor(row, role, stimulus_id):
        field = ACTOR_FIELDS[role]
        name = row[f"{field} username"]
        handle = row[f"{field} handle"].removeprefix("@")
        if not name or not re.fullmatch(r"[A-Za-z0-9_.-]+", handle):
            raise ValueError(f"Stimulus {stimulus_id}: invalid or missing {role} account.")
        picture = asset(row[f"{field} account display photo filename"], "actors", PICTURES, stimulus_id)
        key = handle.casefold()
        existing = actors.get(key)
        actor_row = {"username": handle, "name": name, "picture": picture}
        if existing and existing != actor_row:
            raise ValueError(f"Stimulus {stimulus_id}: conflicting details for @{handle}.")
        actors[key] = actor_row
        return handle

    for row in rows:
        stimulus_id = row["Stimuli ID"]
        seed_id = f"stimulus-{stimulus_id}"
        image = asset(row[SEED_IMAGE], "posts", PICTURES, stimulus_id)
        video = asset(row[SEED_VIDEO], "posts", VIDEO, stimulus_id)
        text = row["Seed tweet text"]
        quote = row["Quote tweet text"]
        if (image and video) or not (text or image or video):
            raise ValueError(f"Stimulus {stimulus_id}: invalid seed post text or media.")
        posts.append({
            "id": seed_id, "actor": actor(row, "seed", stimulus_id), "body": text,
            "time": "-72:00" if quote else "-0:30", "picture": image, "video": video, "quoteOf": "",
        })
        visible_post = seed_id
        if quote:
            visible_post = seed_id + "-quote"
            posts.append({
                "id": visible_post, "actor": actor(row, "quote", stimulus_id), "body": quote,
                "time": "-0:30", "quoteOf": seed_id,
            })
        first_id = f"{seed_id}-reply-1"
        for role, id_, parent, time in (
            ("first", first_id, "", "-0:29"),
            ("second", f"{seed_id}-reply-2", first_id, "-0:28"),
        ):
            reply = row[f"{ACTOR_FIELDS[role]} text"]
            if reply:
                if parent and not row["First reply text"]:
                    raise ValueError(f"Stimulus {stimulus_id}: a second reply needs a first reply.")
                comments.append({
                    "id": id_, "postID": visible_post, "replyToID": parent, "body": reply,
                    "actor": actor(row, role, stimulus_id), "time": time,
                })

    output.mkdir(parents=True, exist_ok=False)
    shutil.copy2(TEMPLATE / "study.yaml", output / "study.yaml")
    shutil.copytree(TEMPLATE / "pages", output / "pages")
    for name, fields, data in (
        ("actors.csv", ("username", "name", "picture"), actors.values()),
        ("posts.csv", ("id", "actor", "time", "body", "picture", "video", "quoteOf"), posts),
        ("comments.csv", ("id", "postID", "replyToID", "actor", "time", "body"), comments),
    ):
        with (output / name).open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=fields)
            writer.writeheader()
            writer.writerows(data)
    for target, original in assets.items():
        (output / target).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, output / target)
    return {"stimuli": len(rows), "actors": len(actors), "posts": len(posts),
            "comments": len(comments), "media": len(assets)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("media", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(convert_stimuli(args.csv, args.media, args.output)))
    except ValueError as error:
        parser.exit(1, f"{error}\n")
