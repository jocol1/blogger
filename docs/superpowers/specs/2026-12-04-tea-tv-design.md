# Tivi chung ở quảng trường quán trà đá

Ngày: 2026-12-04. Cỡ việc: thay đổi nhỏ (một tính năng thêm vào quán `/tra-da` đang có).

## Muốn gì

Quảng trường có một tivi to. Ai lại gần thì dán link YouTube vào, video hiện lên tivi cho cả quán xem chung.

**Làm**
- Video chạy thẳng trên màn hình tivi trong cảnh 3D (bạn chốt: "chỉ trên tivi").
- Mọi người xem cùng một đoạn.

**Không làm**
- Không có ô video nhỏ ở góc hay cửa sổ xem riêng.
- Không có hàng chờ video, danh sách phát, tìm kiếm YouTube, hay khung chat riêng cho tivi.
- Máy không chạy được 3D thì không có tivi.

**Coi là hỏng nếu**
- Đang chơi trò chơi mà vẫn nghe tiếng tivi hoặc vẫn tải video.
- Không ai xem mà quán vẫn nặng hơn trước.
- Một người chiếm tivi hoặc dán video bậy mà không ai tắt được.

## Hai cách đã cân nhắc

| | Cách 1: video chạy thẳng trên tivi | Cách 2: tivi hiện ảnh bìa, bấm mới chiếu |
|---|---|---|
| Được | Đúng kiểu cả quán xem chung | Nhẹ hơn nhiều, hình to rõ trên điện thoại |
| Mất | Ai thấy tivi đều tải video; người đi ngang bị video che | Ai chưa bấm chỉ thấy ảnh đứng yên |

**Bạn chọn cách 1.**

## Ràng buộc

- Video YouTube không vẽ được vào cảnh 3D. Phải đặt khung phát của YouTube đè đúng lên màn hình tivi và đi theo góc nhìn.
- Điều khoản YouTube: khung phát không nhỏ hơn 200×200 điểm ảnh, và không được đặt nút hay hình gì đè lên khung phát.
- Trình duyệt thường chỉ cho tự phát khi tắt tiếng.
- Trang quán đang chặn nội dung ngoài. Chỉ mở thêm `www.youtube-nocookie.com` (khung phát) và `i.ytimg.com` (ảnh bìa). Không nạp mã lệnh của YouTube vào trang.

## Cách hoạt động

**Tivi trong quán**
- Đặt sát tường phía sau, bên phải quầy trà, cao hơn đầu người, rộng cỡ bảng giá. Chỗ chân tivi không đi xuyên qua được.
- Chưa có video: màn hình chờ ghi "Lại gần để bật video".

**Bật video**
- Đi tới trước tivi (đang đứng, không ngồi) thì hiện nút "Bật video · E", mở hộp dán link.
- Nhận link `youtube.com`, `youtu.be`, `shorts`, `live`. Máy chủ hỏi YouTube xem video có tồn tại và cho nhúng không, rồi lấy tên video.
- Cả quán thấy video, tên video và "do {tên} bật".

**Xem**
- Ai có tivi trên màn hình thì video tự chạy, tắt tiếng, đúng đoạn đang chiếu.
- Nút "Bật tiếng" nằm ngay dưới tivi, không đè lên video.
- Tivi ra khỏi màn hình vài giây, hoặc mở trò chơi, sảnh bàn, bảng giá, đấm nhau: gỡ khung phát, hết tiếng, hết tốn mạng. Quay lại thì chạy tiếp đúng đoạn.
- Tivi nằm ngoài màn hình hoặc hiện quá nhỏ (dưới 200 điểm ảnh chiều cao): chỉ thấy ảnh bìa, kèm nút "Xem tivi" để đưa góc nhìn tới và phóng to. Đi một bước là góc nhìn về lại nhân vật.

## Luật (tôi đề xuất, bạn sửa nếu không hợp)

- Phải đứng gần tivi mới bật được video. Máy chủ kiểm tra vị trí.
- Người bật được đổi hoặc tắt bất cứ lúc nào. Người khác phải chờ 3 phút.
- Mỗi người bật tối đa 3 lần mỗi phút.
- Hết video thì tivi về màn hình chờ.
- Trang quản trị `/tra-da/admin` có nút "Tắt tivi".

## Phần tôi tự quyết

- Trạng thái tivi giữ trong bộ nhớ máy chủ (giống lời mời chơi). Máy chủ khởi động lại thì tivi tắt.
- Máy của người bật báo độ dài video để máy chủ biết lúc nào tắt. Không biết độ dài (hoặc phát trực tiếp) thì tự tắt sau 3 giờ.
- Người vào sau được tính đúng giây đang chiếu theo giờ máy chủ. Lệch vài giây giữa các máy là chấp nhận được.

## Kiểm tra

- Test máy chủ: link hợp lệ và không hợp lệ, đứng xa, ngồi, luật 3 phút, giới hạn số lần, hết video, quản trị tắt.
- Trình duyệt 2 người: A bật, B thấy cùng đoạn; B mở trò chơi thì khung phát biến mất; quay lại thì chạy tiếp.
- Cỡ màn hình 844×390, 667×375 và 1280×800: khung phát khớp màn hình tivi.
- Đo lại độ nặng khi không có video: không được tăng đáng kể.

## Rủi ro còn lại

- iPhone có thể không cho bật tiếng bằng nút ngoài khung phát. Khi đó người xem chạm vào chính video. Cần thử trên máy thật.
- Người đi ngang trước tivi sẽ bị video che.
- Một số video YouTube không cho nhúng; tivi báo lỗi và không bật.
- Quảng cáo của YouTube có thể hiện, và mỗi người có thể thấy quảng cáo khác nhau nên lệch đoạn.
