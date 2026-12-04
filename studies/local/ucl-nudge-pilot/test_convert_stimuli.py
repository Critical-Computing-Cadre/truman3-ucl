import csv
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from convert_stimuli import convert_stimuli


HEADERS = [
    "Stimuli ID", "Tweet format image", "Seed tweet text",
    "Image posted with seed tweet filename", "Video posted with seed tweet filename",
    "Seed tweet username", "Seed tweet handle", "Seed tweet account display photo filename",
    "Quote tweet text ", "Quote tweet username", "Quote tweet handle",
    "Quote tweet account display photo filename", "First reply text",
    "First reply username", "First reply handle", "First reply account display photo filename",
    "Second reply text ", "Second reply username", "Second reply handle",
    "Second reply account display photo filename", "Mode toxicity score (from pilot)",
]


class ConvertStimuliTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.media = self.root / "media-input"
        self.media.mkdir()
        self.input = self.root / "input.csv"
        self.output = self.root / "out"
        self.seed = dict(zip(HEADERS, [
            "5", "old screenshot", "Seed line", "", "video_05", "Seed", "@seed_writer",
            "seed_05.png", "Quote line", "Quote", "@quote_writer", "", "First comment",
            "First", "@first_writer", "", "Second comment", "Second", "@second_writer", "", "5",
        ]))

    def save(self, *rows):
        with self.input.open("w", newline="", encoding="utf-8") as file:
            writer = csv.DictWriter(file, fieldnames=HEADERS)
            writer.writeheader()
            writer.writerows(rows)

    def output_rows(self, file):
        with (self.output / file).open(newline="", encoding="utf-8") as stream:
            return list(csv.DictReader(stream))

    def test_preserves_quote_reply_tree_and_linked_media(self):
        (self.media / "video_05.mp4").write_bytes(b"fake video")
        (self.media / "seed_05.png").write_bytes(b"fake picture")
        self.save(self.seed)
        result = convert_stimuli(self.input, self.media, self.output, expected_count=1)
        seed, quote = self.output_rows("posts.csv")
        first, second = self.output_rows("comments.csv")
        self.assertEqual(result["stimuli"], 1)
        self.assertEqual(seed["video"], "video_05.mp4")
        self.assertEqual(quote["quoteOf"], seed["id"])
        self.assertEqual(first["postID"], quote["id"])
        self.assertEqual(second["postID"], quote["id"])
        self.assertEqual(second["replyToID"], first["id"])
        self.assertEqual(self.output_rows("actors.csv")[0]["username"], "seed_writer")
        self.assertTrue((self.output / "media/posts/video_05.mp4").is_file())
        self.assertTrue((self.output / "media/actors/seed_05.png").is_file())
        self.assertNotIn("toxicity", (self.output / "posts.csv").read_text())

    def test_stops_before_creating_output_when_media_is_missing(self):
        self.save(self.seed)
        with self.assertRaisesRegex(ValueError, "video_05"):
            convert_stimuli(self.input, self.media, self.output, expected_count=1)
        self.assertFalse(self.output.exists())

    def test_rejects_duplicate_ids(self):
        self.save(self.seed, self.seed)
        with self.assertRaisesRegex(ValueError, "Duplicate stimulus ID"):
            convert_stimuli(self.input, self.media, self.output, expected_count=2)
