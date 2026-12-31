"""Reconstruct a textured yarn figurine as a colored triangle mesh, locally."""
import os
import sys
from pathlib import Path

ENGINE = os.environ.get('LEN_ENGINE_DIR') or Path(__file__).resolve().parents[1] / 'engine' / 'len'
ROOT = Path(ENGINE).resolve() / 'mesh'
sys.path.insert(0, str(ROOT / 'TripoSR-107cefdc244c39106fa830359024f6a2f1c78871'))

import numpy as np
import onnxruntime as ort
import torch
import trimesh
from omegaconf import OmegaConf
from PIL import Image
from scipy.ndimage import binary_fill_holes
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from tsr.system import TSR
from len_surface import project

torch.set_num_threads(8)


def isolate(filename):
    image = Image.open(filename).convert('RGB')
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 6
    session = ort.InferenceSession(str(ROOT / 'segment.onnx'), opts, providers=['CPUExecutionProvider'])
    data = np.asarray(image.resize((1024, 1024)), dtype=np.float32) / 255 - .5
    mask = session.run(None, {session.get_inputs()[0].name: data.transpose(2, 0, 1)[None]})[0].squeeze()
    mask = (mask - mask.min()) / max(float(np.ptp(mask)), .001)
    # White embroidery can be partially classified as background. Preserve
    # uncertain islands inside the toy, leaving open or clear gaps intact.
    interior = binary_fill_holes(mask > .65)
    mask[interior & (mask > .08)] = 1.
    mask = Image.fromarray(np.uint8(mask * 255)).resize(image.size)
    bounds = mask.point(lambda a: 255 if a > 100 else 0).getbbox()
    if not bounds:
        raise ValueError('No foreground detected')
    w, h = bounds[2]-bounds[0], bounds[3]-bounds[1]
    side = int(max(w, h) / .83)
    canvas = Image.new('RGB', (side,side), (128,128,128))
    canvas.paste(image.crop(bounds), ((side-w)//2, (side-h)//2), mask.crop(bounds))
    matte = Image.new('L', (side,side), 0)
    matte.paste(mask.crop(bounds), ((side-w)//2, (side-h)//2))
    return (canvas.resize((512,512), Image.Resampling.LANCZOS),
            np.asarray(canvas, dtype=np.float32), np.asarray(matte, dtype=np.float32)/255)


def attach(mesh, groups):
    """Move a detached part, such as a tail, back until it touches the body.

    It only moves along the camera axis, so the front photo still lines up.
    """
    groups = sorted(groups, key=len, reverse=True)
    verts = np.array(mesh.vertices)
    body = verts[np.unique(mesh.faces[groups[0]])]
    for group in groups[1:]:
        ids = np.unique(mesh.faces[group])
        gap, near = cKDTree(body[:, :2]).query(verts[ids, :2], k=12)
        depth = body[near, 2] - verts[ids, 2][:, None]
        depth[gap > .06 * np.ptp(body[:, 1])] = np.inf
        shift = depth.ravel()[np.abs(depth).argmin()]
        if np.isfinite(shift):
            verts[ids, 2] += shift
    mesh.vertices = verts


@torch.inference_mode()
def reconstruct(image):
    config = OmegaConf.load(ROOT / 'config.yaml')
    OmegaConf.resolve(config)
    config.image_tokenizer.pretrained_model_name_or_path = str(ROOT / 'dino.json')
    model = TSR(config)
    model.load_state_dict(torch.load(ROOT / 'model.ckpt', map_location='cpu', weights_only=True))
    model.eval()
    scene = model([image], device='cpu')[0]
    radius = model.renderer.cfg.radius
    resolution = 160
    axis = torch.linspace(-radius, radius, resolution)
    yz = torch.cartesian_prod(axis, axis)
    densities = []
    for x in axis.split(4):
        positions = torch.cat([x.repeat_interleave(len(yz))[:,None], yz.repeat(len(x),1)], dim=1)
        values = model.renderer.query_triplane(model.decoder, positions, scene)
        densities.append(values['density_act'].ravel())
    grid = torch.cat(densities).view(resolution,resolution,resolution).numpy()
    vertices, faces, _, _ = marching_cubes(grid, level=25, allow_degenerate=False)
    vertices = vertices * (2*radius/(resolution-1)) - radius
    # TripoSR uses +Z up, with the reference camera on +X. glTF uses +Y up.
    colors = model.renderer.query_triplane(model.decoder, torch.tensor(vertices.copy()), scene)['color']
    colors = np.clip(colors.numpy(), 0, 1)
    mesh = trimesh.Trimesh(vertices=vertices[:,[1,2,0]], faces=faces, vertex_colors=np.rint(colors*255).astype('uint8'), process=False)
    # Drop small fragments floating away from the toy.
    groups = trimesh.graph.connected_components(mesh.face_adjacency, nodes=np.arange(len(mesh.faces)), min_len=1)
    keep = [g for g in groups if len(g) > .02 * len(mesh.faces)]
    if keep:
        attach(mesh, keep)
        mesh.update_faces(np.concatenate(keep))
        mesh.remove_unreferenced_vertices()
    if mesh.volume < 0:
        mesh.invert()
    mesh.apply_translation(-mesh.bounding_box.centroid)
    mesh.apply_scale(2 / mesh.extents.max())
    return mesh


if __name__ == '__main__':
    image, rgb, alpha = isolate(sys.argv[1])
    back = isolate(sys.argv[3])[1:] if len(sys.argv) > 3 else None
    model = project(reconstruct(image), rgb, alpha, back)
    model.export(sys.argv[2], file_type='glb')
    print(len(model.vertices), len(model.faces), model.extents)
