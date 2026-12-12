from pathlib import Path
import struct
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import build


class InputTest(TestCase):
    def test_missing_title_does_not_shorten_a_movie(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            header = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR" + struct.pack(">II", 1080, 1920)
            for name in ("raw", "type-zh", "type-en"):
                (root / name).mkdir()
                (root / name / "0000.png").write_bytes(header)
            plan = dict(frames=[dict(n=0, raw=0), dict(n=1, raw=0)], size=[1080, 1920])
            with patch.object(build, "duration", 1), patch.object(build, "fps", 2):
                with self.assertRaisesRegex(FileNotFoundError, r"0001\.png"):
                    build.check_inputs(root, plan)
                for name in ("type-zh", "type-en"):
                    (root / name / "0001.png").write_bytes(header)
                build.check_inputs(root, plan)
                plan["size"] = [1920, 1080]
                with self.assertRaisesRegex(ValueError, "1920"):
                    build.check_inputs(root, plan)

    def test_no_assembly_with_a_truncated_cue_sheet(self):
        with self.assertRaisesRegex(ValueError, "720"):
            build.check_inputs(Path.cwd(), dict(frames=[], size=[1920, 1080]))
