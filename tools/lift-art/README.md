# Hình của trò thang máy "Ca đêm nhà B7"

Nét vẽ: hoạt hình 2D kiểu anime kinh dị. Người dựng từ MPFB (MakeHuman cho Blender), tô mảng phẳng,
viền mực, mặt và tóc vẽ riêng. Không dùng đèn, nên màu ra giống nhau ở mọi cảnh.

| Tệp | Việc |
|---|---|
| `common.py` | Dựng người, dáng đứng và bước đi |
| `anime.py` | Tô anime, viền mực, mặt (thường và ma), tóc |
| `places.py` | Trong thang và hành lang; thông số máy quay dùng chung với game |
| `sample.py` | Ảnh mẫu để duyệt |

## Cài một lần

Cần Blender 5.3. Mọi thứ nằm trong `output/lift-art/` (git bỏ qua), không đụng cài đặt Blender của máy.

1. Tải [MPFB 2.0.18](https://codeload.github.com/makehumancommunity/mpfb2/zip/refs/tags/v2.0.18) (GPLv3),
   nén lại thư mục `src/mpfb` thành một zip.
2. Tải [makehuman_system_assets_cc0.zip](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip) (CC0, 267 MB).
3. Cài vào hồ sơ riêng:

```powershell
$env:BLENDER_USER_RESOURCES = "$PWD\output\lift-art\blender-user"
```

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --command extension install-file -r user_default --enable <mpfb.zip>
```

4. Giải nén gói tài nguyên vào `output/lift-art/blender-user/extensions/.user/user_default/mpfb/data/`.

## Render

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python-exit-code 1 --python tools/lift-art/sample.py -- "$PWD\output\lift-art\peek" all
```
