# Nhân vật của Ném đá hàng xóm

Ảnh được render từ ba file Blender người dùng cung cấp trong `E:/01 Project/3Agent/04-Thu-nghiem/Blender-2D`.

| Nhân vật | File nguồn | Mã rig |
|---|---|---|
| Spin | `chong-chong/chong-chong-bieu-cam.blend` | CC |
| Smash | `vot-bac/vot-bac.blend` | VB |
| Mochi | `mochi/mochi.blend` | MC |

Chạy Blender ở chế độ nền, mở file nguồn, chạy `tools/stone-art/render.py` và truyền ba tham số sau `--`, gồm đường dẫn tuyệt đối tới thư viện nhân vật, mã rig và thư mục ảnh đầu ra. Script chỉ render, không lưu thay đổi vào file Blender nguồn.

Script dùng `cong-cu/dien_vien.py` và `cong-cu/ve_gp.py` của thư viện để đặt khớp và biểu cảm. Các ảnh `idle`, `wind`, `throw`, `hit`, `win` có cùng khung 720×720 và vị trí chân. `card` có khung riêng để ba nhân vật đều rõ trong màn hình chọn.

Nén mỗi ảnh PNG bằng ffmpeg với `-c:v libwebp -quality 86 -compression_level 6`, lưu vào `public/tea/stones/<nhân vật>-<dáng>.webp`. Bộ hình chỉ tải khi mở trò.
