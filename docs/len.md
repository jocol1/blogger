# Len Ơi

## Chạy thử

Chạy `npm start`, mở `/len`. Dùng ba hồ sơ trình duyệt riêng vì quản trị viên, thợ và khách dùng chung cookie phiên của website.

1. Khách chọn mẫu từ bộ sưu tập hoặc vào `/len/tao`. Với bản xem thử miễn phí, chọn **Lưu mẫu** để vào tài khoản. Form luôn mở ở **Đăng nhập**, bấm **Đăng ký** để tạo tài khoản mới và nhập lại mật khẩu. Tên có dấu và khoảng trắng được chấp nhận, "Lộc Len" và "loclen" là cùng một tài khoản. Phiên giữ 30 ngày. Bấm **Tìm thợ làm mẫu**, chọn kích thước và gửi yêu cầu. Mẫu đã tạo nằm ở `/len/mau`. Danh sách yêu thích lưu riêng trên từng trình duyệt.
2. Thợ đăng ký tài khoản ở `/len/xuong`, điền tên tiệm, mô tả và liên hệ riêng để xét duyệt.
3. Quản trị viên đăng nhập qua `/xin-tien/admin/login` bằng mật khẩu quản trị hiện có, sau đó mở `/len/admin` để duyệt thợ.
4. Thợ mở lại xưởng, chọn yêu cầu và ra giá gồm số tiền, số ngày và điểm mạnh. Thợ thấy có bao nhiêu người ra giá, giá thấp nhất và thời gian nhanh nhất, không thấy tên thợ khác. Thợ được sửa hoặc rút giá đến khi khách chọn. Khách xem `/len/don-hang`, sắp xếp theo giá hoặc thời gian, chọn một thợ và nhập thông tin giao hàng. Khi thử chỉ dùng thông tin giả.
5. Khi chạy ngoài production và không có Firestore, dữ liệu thử lưu ở `data/len.json` cho một tiến trình. Quản trị viên có nút giả lập thanh toán trong đơn. Chế độ này không xuất QR và không nhận tiền. Production cần Firestore để đăng nhập hoặc đăng ký.
6. Sau thanh toán, khách và thợ trao đổi trong đơn. Thợ gửi ảnh thật, khách yêu cầu sửa hoặc duyệt. Thợ nhập mã vận đơn rồi khách xác nhận nhận hàng. Khi có khiếu nại, đơn dừng cho đến khi quản trị viên xử lý.
7. Quản trị viên kiểm tra số tiền, liên hệ thợ, tự chuyển tiền và nhập mã giao dịch vào đơn. Khi hoàn tiền cũng cần thực hiện chuyển khoản bên ngoài trước khi ghi nhận.

## Chế độ tạo hình

Trên localhost có cài mô hình tạo ảnh, trang `/len/tao` mặc định chọn **AI theo ảnh · 6 góc nhìn**. Chọn ảnh, kiểu mẫu và kích thước, rồi ghi những chi tiết muốn giữ như tư thế, nét mặt hoặc họa tiết. Khi bấm **Tạo búp bê bằng AI**, web vẽ mặt trước, tiếp theo là ba góc quanh thân (trái, sau, phải), rồi phía trên và phía dưới. Vuốt ngang, bấm ảnh nhỏ hoặc dùng phím mũi tên để đổi góc. Góc nào chưa ưng có thể vẽ lại riêng. AI ước đoán phần khuất nên các góc có thể lệch nhau ở chi tiết nhỏ hoặc tư thế.

**Tải ảnh mẫu** xuất một ảnh WebP ghép đủ sáu góc. **Lưu mẫu và tìm thợ** gửi chính ảnh ghép này để thợ thấy cả mặt sau và hai bên.

### Chibi có sẵn · Đổi màu

Trong chế độ **AI theo ảnh**, mục **Nét mặt** mặc định là **Theo ảnh**. Có thể chọn **Cười tít mắt**, **Mắt long lanh** hoặc **Nháy mắt** trước khi tạo. Lựa chọn này hướng dẫn AI vẽ biểu cảm trên mẫu mới. Nếu ảnh là thú thật, chọn **Thú cưng** để AI chú ý đến dáng tai, vằn và màu lông.

Chọn **Chibi có sẵn** để thử màu miễn phí bằng Three.js trong trình duyệt có WebGL. Ảnh gốc ở trên thiết bị. [Pico.js](https://github.com/nenadmarkus/picojs) dùng [facefinder v3](https://github.com/nenadmarkus/pico/tree/7d550c7/rnt/cascades) để ước tính vị trí khuôn mặt. Tệp và giấy phép nằm ở `public/len/vendor`. Khi không tìm được mặt, ứng dụng lấy mẫu màu ở giữa ảnh. Tóc, da, áo và phụ kiện có thể chỉnh tay. Mắt, miệng và dáng búp bê dùng hình khối chibi có sẵn.

Với hình vẽ toàn thân nền trơn, ứng dụng tách phần khác màu nền và so sánh các vùng màu để ước tính trang phục, mũ, chong chóng và chân nhấc lên. Có thể bật **Hoạt hình** và tự đổi các chi tiết nếu ứng dụng đoán sai. Mỗi tư thế dùng hình khối dựng sẵn. Liên kết **Mở mẫu ở thẻ mới** chỉ chứa màu và lựa chọn tạo hình của một búp bê hoạt hình, không chứa ảnh đầu vào.

Với chibi, kéo để xoay, cuộn để thu phóng. **Tải 3D** xuất GLB và **Tải ảnh mẫu** xuất WebP. Chọn **Lưu mẫu và tìm thợ** để gửi ảnh mặt trước cùng thông tin mẫu lên máy chủ. Thư viện chỉ lưu ảnh 2D.

### AI theo ảnh trên máy không cần khóa API

- Trên Windows x64 có uv, Python 3.12 và GPU hỗ trợ Vulkan, chạy `./scripts/install-len.ps1` trong PowerShell từ thư mục dự án. Bộ cài tải khoảng 8 GB (nên có 14 GB trống), kiểm tra SHA-256 và lưu trong `engine/len/` đã loại khỏi Git. Khởi động lại máy chủ và vào `http://localhost:3617/len/tao` nếu dùng cổng 3617. Dùng cổng tương ứng nếu cấu hình khác.
- Chế độ này dùng [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/models/flux2.md) với [FLUX.2 Klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B), Qwen3 4B và VAE. Tạo từng ảnh 640 × 640, tối đa 15 yêu cầu mỗi giờ theo IP, không trừ lượt hoặc gọi dịch vụ bên ngoài. Tệp tạm được xóa sau khi xử lý. Chỉ hoạt động trên localhost ngoài production khi không có Firestore. Đặt `LEN_LOCAL_AI=false` để tắt. Máy chủ hosting không tự dùng GPU máy cá nhân.
- Bên trái và mặt sau được vẽ chung trong một ảnh rồi cắt ra để quần áo, vành mũ và màu khớp nhau. Bên phải là bên trái lật gương, nên chi tiết chỉ có ở một bên (túi đeo, hoa cài) sẽ xuất hiện ở cả hai bên. Mẫu có hai nhân vật vẽ từng góc vì vẽ chung dễ bị dính hình. Tối đa 60 lần vẽ góc mỗi giờ theo IP. Câu lệnh của từng góc nằm trong `features/len/local.js`. Web không còn dựng khối 3D từ ảnh. `scripts/len-mesh.py`, `scripts/len_surface.py` và `engine/len/mesh` không còn được dùng khi chạy web.
- Các tệp mô hình nằm trong `engine/len`, không đóng gói cùng website. Nếu dự án nằm trên ổ HDD, chép cả thư mục `engine/len` sang ổ SSD rồi đặt `LEN_ENGINE_DIR` trong `.env` tới bản chép đó. Xóa biến này để dùng lại bản trong dự án. Khi máy chủ chưa có mô hình tạo ảnh, giao diện mặc định dùng chibi có sẵn. Không cần tải lại bộ cài khi chỉ thay đổi giao diện.

## Cấu hình

Các biến trong `.env.example` được đọc khi máy chủ khởi động. Chỉ lưu khóa và thông tin tài khoản ở máy chủ.

- `LEN_OPENAI_API_KEY` dùng cho API chỉnh sửa ảnh. Nếu để trống, web thử dùng `OPENAI_API_KEY`. Mặc định `LEN_IMAGE_MODEL=gpt-image-2`. Lệnh gọi có thể phát sinh chi phí kể cả với lượt miễn phí. Ảnh gốc được chuẩn hóa, gửi kèm yêu cầu tới OpenAI và không ghi xuống kho ảnh của tiệm. Web lưu ảnh kết quả và ảnh thành phẩm. Chỉ một lượt tạo được chạy đồng thời trên mỗi tài khoản. Lỗi tạo ảnh không trừ lượt.
- `LEN_FREE_CREDITS=1` cấp cho tài khoản mới. Tài khoản hiện chưa xác minh email hoặc số điện thoại. Trước khi mở công khai nên giới hạn ngân sách nhà cung cấp và cân nhắc đặt số lượt miễn phí về 0. Gói thử nghiệm 1, 5, 15 lượt có giá 5.000đ, 20.000đ, 50.000đ. Xem `packs` trong `features/len/service.js`.
- `LEN_COMMISSION_PERCENT=15` tính trên giá sản phẩm, làm tròn đến đồng. Phí vận chuyển do khách trả riêng. Tỷ lệ được lưu tại lúc tạo yêu cầu, số tiền được chốt khi chọn báo giá. Doanh thu hoa hồng chỉ tính các đơn khách đã nhận.
- `LEN_PAYMENTS=false` mặc định. Chỉ đặt thành `true` khi đã sẵn sàng nhận tiền, kiểm tra quy trình thu hộ, hoàn tiền và chi trả. Cần Firestore, `DONATION_BANK_CODE`, `DONATION_BANK_ACCOUNT`, `DONATION_BANK_ACCOUNT_NAME` và `SEPAY_WEBHOOK_API_KEY`. Các gói lượt còn cần khóa AI.
- Dùng chung webhook `POST /api/webhooks/sepay`. Mã đơn bắt đầu bằng `LENO`, mã mua lượt bắt đầu bằng `LENI`, sau đó là 12 ký tự hệ thập lục phân. Kiểm tra cấu hình ngân hàng giữ nguyên mã này trong nội dung chuyển khoản. Webhook chỉ chấp nhận đúng số tiền cho giao dịch đang chờ. Giao dịch trùng ID bị bỏ qua. Kiểm tra `donation_sepay_events` khi gặp `len_review`, `len_disabled` hoặc `ambiguous` để đối chiếu thủ công. Không cộng vào ví game.
- Dữ liệu Firestore gồm `len_users`, `len_designs`, `len_pictures`, `len_orders`, `len_packs`. Chỉ máy chủ cần truy cập. Dùng HTTPS, cấu hình `SESSION_SECRET` và `ADMIN_PASSWORD` riêng khi triển khai. Phiên dùng kho phiên hiện có của ứng dụng, người dùng cần đăng nhập lại khi máy chủ khởi động lại.

## Kiểm tra

Chạy `node --test tests/len.test.js tests/donations.test.js`. Các kiểm thử dùng ảnh minh họa, dịch vụ giả và dữ liệu tạm, không cần chuyển tiền hoặc gọi AI thật.

Phiên bản này chỉ đặt làm từ ảnh minh họa. Việc tạo và bán công thức móc len sẽ triển khai riêng.
