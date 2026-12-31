# Run in PowerShell on Windows x64 with a Vulkan-capable GPU.
$ErrorActionPreference = 'Stop'
$root = Join-Path (Split-Path -Parent $PSScriptRoot) 'engine/len'
New-Item -ItemType Directory -Path $root -Force | Out-Null
function Get-LenArtifact($name, $url, $sha256) {
    $target = Join-Path $root $name
    $part = "$target.part"
    if (Test-Path -LiteralPath $target) {
        if ((Get-FileHash -LiteralPath $target).Hash -eq $sha256) { return }
        throw "Existing $name has unexpected checksum."
    }
    Write-Host "Downloading $name"
    curl.exe --fail --location --silent --show-error --retry 3 --connect-timeout 30 --continue-at - --output $part $url
    if ($LASTEXITCODE -ne 0) { throw "Download failed for $name" }
    if ((Get-FileHash -LiteralPath $part).Hash -ne $sha256) { throw "Invalid checksum for $name" }
    Move-Item -LiteralPath $part -Destination $target
}

Get-LenArtifact 'vulkan.zip' 'https://github.com/leejet/stable-diffusion.cpp/releases/download/master-1352-400a530/sd-master-400a530-bin-win-vulkan-x64.zip' '8deed846e8ca3d3aff009f64bbde37b23719b9484e8fd091382640bfecce694a'
Expand-Archive -LiteralPath (Join-Path $root 'vulkan.zip') -DestinationPath (Join-Path $root 'bin') -Force
Get-LenArtifact 'klein.gguf' 'https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF/resolve/main/flux-2-klein-4b-Q4_0.gguf' 'd1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4'
Get-LenArtifact 'qwen.gguf' 'https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf' 'f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a'
Get-LenArtifact 'vae.safetensors' 'https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/resolve/main/split_files/vae/flux2-vae.safetensors' '868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3'
$mesh = Join-Path $root 'mesh'
New-Item -ItemType Directory -Path $mesh -Force | Out-Null
Get-LenArtifact 'mesh/repo.zip' 'https://codeload.github.com/VAST-AI-Research/TripoSR/zip/107cefdc244c39106fa830359024f6a2f1c78871' 'a7b3871a1b4377bef96cbfb99bdc952bdd4f5df9f65fea4208d978a343fd1162'
Expand-Archive -LiteralPath (Join-Path $mesh 'repo.zip') -DestinationPath $mesh -Force
$repo = 'https://huggingface.co/stabilityai/TripoSR/resolve/5b521936b01fbe1890f6f9baed0254ab6351c04a'
Get-LenArtifact 'mesh/model.ckpt' "$repo/model.ckpt" '429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee'
Get-LenArtifact 'mesh/config.yaml' "$repo/config.yaml" '74ca708ce086bf68e97709ea6b3d91f14717921c04691e84043f0eb8fcc68e62'
Get-LenArtifact 'mesh/dino.json' 'https://huggingface.co/facebook/dino-vitb16/resolve/main/config.json' 'b87c0270b97db085fd82cf114a761fd0f62ae7914fbd407c752a2260646b689c'
Get-LenArtifact 'mesh/segment.onnx' 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx' '60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a'
$python = Join-Path $mesh 'venv/Scripts/python.exe'
if (!(Test-Path -LiteralPath $python)) {
    uv venv --python 3.12 (Join-Path $mesh 'venv')
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the local environment.' }
}
uv pip install --python $python 'torch==2.8.0+cpu' --index-url https://download.pytorch.org/whl/cpu --no-cache
if ($LASTEXITCODE -ne 0) { throw 'Torch installation failed.' }
uv pip install --python $python 'transformers==4.48.3' 'omegaconf==2.3.0' einops trimesh pillow 'numpy<2' scipy scikit-image onnxruntime imageio --no-cache
if ($LASTEXITCODE -ne 0) { throw '3D dependencies failed.' }
& $python (Join-Path $PSScriptRoot 'prepare-len-mesh.py')
if ($LASTEXITCODE -ne 0) { throw 'TripoSR setup failed.' }
Write-Host "Ready: $root"
