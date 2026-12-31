"""Adapt the pinned, local copy of TripoSR for offline inference on Windows."""
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'engine' / 'len' / 'mesh'
tsr = root / 'TripoSR-107cefdc244c39106fa830359024f6a2f1c78871' / 'tsr'


def replace(file, old, new):
    path = tsr / file
    source = path.read_text(encoding='utf8')
    if new in source and old not in source:
        return
    if old not in source:
        raise ValueError(f'Unexpected TripoSR source in {file}')
    path.write_text(source.replace(old, new), encoding='utf8')


# IS-Net and skimage are run directly in len-mesh.py, so these optional
# dependencies should only load if the upstream helper functions are called.
replace('utils.py', '\nimport rembg\n', '\n# rembg is optional\n')
replace('utils.py', '        image = rembg.remove(', '        import rembg as bg\n        image = bg.remove(')
replace('models/isosurface.py', '\nfrom torchmcubes import marching_cubes\n', '\n# optional CUDA extension\n')
replace('models/isosurface.py', '        self.mc_func: Callable = marching_cubes',
        '        from torchmcubes import marching_cubes\n        self.mc_func = marching_cubes')
replace('models/tokenizers/image.py',
        'hf_hub_download(\n                    repo_id=self.cfg.pretrained_model_name_or_path,\n                    filename="config.json",\n                )',
        'self.cfg.pretrained_model_name_or_path')
