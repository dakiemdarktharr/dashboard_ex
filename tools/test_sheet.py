"""Run with python -m unittest discover -s tools -p test_sheet.py (requires Pillow)."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image


class SheetTest(unittest.TestCase):
    def render(self, height, sizes):
        with tempfile.TemporaryDirectory() as folder:
            for index, size in enumerate(sizes, 1):
                Image.new("RGB", size, (index, 0, 0)).save(Path(folder, f"frame{index:02}.png"))
            subprocess.run(
                [sys.executable, Path(__file__).with_name("sheet.py").resolve(),
                 "out.png", str(height), "frame*.png"],
                cwd=folder, check=True,
            )
            with Image.open(Path(folder, "out.png")) as sheet:
                return sheet.copy()

    def test_portrait_frames_do_not_overwrite_a_landscape_frame(self):
        sheet = self.render(400, [(390, 844), (1440, 900), (390, 844)])
        counts = {color: count for count, color in sheet.getcolors()}
        self.assertEqual(counts[(2, 0, 0)], 640 * 400)
        self.assertEqual(counts[(1, 0, 0)], 185 * 400)
        self.assertEqual(counts[(3, 0, 0)], 185 * 400)

    def test_wider_last_frame_is_not_clipped(self):
        sheet = self.render(100, [(600, 100), (600, 100), (900, 100)])
        self.assertIn((900 * 100, (3, 0, 0)), sheet.getcolors())

    def test_matching_aspect_ratios_keep_grid_and_gutters(self):
        sheet = self.render(100, [(1800, 200), (900, 100), (450, 50)])
        self.assertEqual(sheet.size, (1816, 216))
        self.assertEqual(sheet.getpixel((899, 99)), (1, 0, 0))
        self.assertEqual(sheet.getpixel((907, 99)), (119, 119, 119))
        self.assertEqual(sheet.getpixel((908, 0)), (2, 0, 0))
        self.assertEqual(sheet.getpixel((0, 108)), (3, 0, 0))

    def test_narrow_frame_keeps_at_least_one_pixel(self):
        sheet = self.render(10, [(1, 100)])
        self.assertIn((10, (1, 0, 0)), sheet.getcolors())
