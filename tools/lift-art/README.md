# Hình của trò thang máy "Ca đêm nhà B7"

Nét vẽ: hoạt hình 2D kiểu anime kinh dị. Người dựng từ MPFB (MakeHuman cho Blender), tô mảng phẳng,
viền mực, mặt và tóc vẽ riêng. Không dùng đèn, nên màu ra giống nhau ở mọi cảnh.

| Tệp | Việc |
|---|---|
| `common.py` | Dựng người và mọi dáng: đi, chạy, bò, hoảng sợ, giãy giụa |
| `anime.py` | Tô anime, viền mực, mặt (thường và ma), tóc |
| `places.py` | Trong thang và hành lang; thông số máy quay dùng chung với game |
| `render.py` | Hình tĩnh của game: phông, người (16 khung một bước đi, 12 khung chạy, 20 khung hoảng sợ), hai con ma phục kích, mặt |
| `people.sh` | Chạy `render.py` cho mọi người, ba tiến trình cùng lúc |
| `pack.py` | Ghép khung thành tấm WebP; cách xếp phải khớp `SHEETS` trong `public/tea/lift-motion.js` |
| `kill.py`, `kill.sh`, `sound.py` | Phim cảnh giết và tiếng |
| `all.sh` | Làm lại tất cả |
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

`tofu.py` render các dáng của cô bán bún đậu: 5 dáng cầm dao cho trò "Đậu phụ né dao", 5 dáng tay không (`watch point scold out nod`) cho "Lạc với hạt dưa"; `tofu_pack.py <thư mục ảnh> <thư mục đích> <cook|owner> <các dáng…>` cắt và nén chúng.

`downhill.py` dựng chân dung bác xe ôm ngủ gật của trò Đổ đèo ghế nhựa. Với hồ sơ Blender ở trên, chạy từ thư mục gốc dự án bằng `blender --background --python-exit-code 1 --python tools/lift-art/downhill.py` để tạo `public/tea/downhill/driver.png`. Cô Ba ở đích dùng lại hai dáng trong `public/tea/nuts/`.
