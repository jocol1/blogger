"""Run with the len mesh environment, without downloading model weights."""
from pathlib import Path
import sys
import unittest

import numpy as np
import trimesh

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from len_surface import project, sample_yarn, smoother, soften_back, soften_profile


class BackSurfaceTest(unittest.TestCase):
    def test_yarn_sampling_interpolates_and_clamps_photo_edges(self):
        photo = np.array([[[0, 20, 30], [100, 20, 40]],
                          [[0, 60, 40], [100, 60, 50]]], dtype=np.uint8)
        points = np.array([[.5, .5], [-.1, .25], [1, 1.1]])
        np.testing.assert_allclose(sample_yarn(photo, points),
                                   [[50, 40, 40], [0, 30, 32.5], [100, 60, 50]])

    def test_profile_rounds_a_spike_without_moving_photo_details(self):
        mesh = trimesh.creation.icosphere(subdivisions=4)
        xyz = mesh.vertices.copy()
        tip = np.argmax(xyz[:, 2])
        xyz[tip, 2] += .055
        links = smoother(mesh.faces, len(xyz))
        for camera in (0, .09, .17, .24):
            result = soften_profile(xyz, links, camera)
            self.assertLess(result[tip, 2], xyz[tip, 2])
            self.assertLessEqual(np.max(abs(result[:, 2] - xyz[:, 2])), .032)
            np.testing.assert_allclose(result[:, :2] / (1-camera*result[:, 2:]),
                                       xyz[:, :2] / (1-camera*xyz[:, 2:]))

    def test_registered_back_survives_subdivision(self):
        mesh = trimesh.creation.icosphere(subdivisions=3)
        mesh.visual.vertex_colors = np.tile([180, 140, 110, 255], (len(mesh.vertices), 1))
        alpha = np.ones((128, 128), dtype=float)
        front = np.full((128, 128, 3), [180, 140, 110], dtype=float)
        back = np.full_like(front, [145, 165, 110])
        result = project(mesh, front, alpha, (back, alpha))
        self.assertTrue(result.is_watertight)
        self.assertEqual(len(result.faces), 16 * len(mesh.faces))
        green = result.visual.vertex_colors[:, 1]
        z = result.vertices[:, 2]
        self.assertGreater(green[z < -.8].mean(), green[z > .8].mean() + 10)

    def test_back_keeps_stripes_the_estimate_is_too_blurry_to_contain(self):
        mesh = trimesh.creation.icosphere(subdivisions=5)
        mesh.visual.vertex_colors = np.tile([190, 145, 90, 255], (len(mesh.vertices), 1))
        alpha = np.ones((256, 256), dtype=float)
        front = np.full((256, 256, 3), [190, 145, 90], dtype=float)
        back = front.copy()
        back[np.arange(256) % 40 < 10] = [30, 25, 30]
        result = project(mesh, front, alpha, (back, alpha))
        rear = result.visual.vertex_colors[result.vertices[:, 2] < -.8, 0]
        self.assertLess(np.percentile(rear, 5), 80)
        self.assertGreater(np.percentile(rear, 60), 140)

    def test_front_is_locked_and_colour_seams_stay_lit(self):
        mesh = trimesh.creation.icosphere(subdivisions=5)
        xyz = mesh.vertices.copy()
        # A light sleeve with a dark cuff used to develop a black outline.
        mesh.visual.vertex_colors = np.where(
            xyz[:, :1] < 0, [17, 110, 84], [240, 190, 150]).astype("uint8")
        colors = mesh.visual.vertex_colors.copy()
        normals = mesh.vertex_normals
        front = normals[:, 2] >= (xyz * normals).sum(axis=1) / 4.55
        result = soften_back(mesh)
        np.testing.assert_array_equal(result.faces, mesh.faces)
        np.testing.assert_array_equal(result.vertices[front], xyz[front])
        after = result.visual.vertex_colors
        np.testing.assert_array_equal(after[front], colors[front])
        self.assertTrue(result.is_watertight)
        self.assertLessEqual(np.linalg.norm(result.vertices - xyz, axis=1).max(), .022001)
        self.assertGreater(after[:, 1].min(), 70)
        self.assertGreater(after[xyz[:, 2] < -.7, 1].std(), 1)
        self.assertTrue(np.any(after[~front] != colors[~front]))


if __name__ == "__main__":
    unittest.main()
