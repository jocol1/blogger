# Ca đêm nhà B7: thang máy kinh dị trong quán trà đá

## Vì sao

Các trò trong quán nhàm. Cần một trò vào được ngay, chơi một mình vẫn vui và cả bàn cùng chơi được.
Lấy ý "canh cửa thang máy" của thể loại đang nổi; tên, nhân vật, luật, hình và âm thanh đều làm mới.

## Đã chốt

- Một mình hoặc cả bàn; cả bàn chung một thang, thấy như nhau, đóng theo số đông.
- Sợ thật, có cảnh ma giết người trực và có cú hù giữa đêm. Luôn có cảnh báo và nút Giảm hù.
- Nét hoạt hình 2D kiểu anime kinh dị, render bằng Blender.
- Nhiều người và nhiều kiểu ma. Không máu me, không cắt xẻ, vì quán có khách nhỏ tuổi.

## Cách làm đã cân nhắc

- **Máy chủ phân xử, gửi theo sự kiện (chọn).** Trình duyệt chỉ nhận giờ đi và giờ tới của từng người, không
  biết ai là ma, nên không soi được. Tốn ít băng thông.
- Trình duyệt tự sinh đêm từ một hạt giống chung: nhẹ máy chủ hơn nhưng đọc mã là biết trước, hỏng bảng điểm.
- Phim cảnh giết render sẵn (chọn) thay vì dựng bằng canvas: đẹp và đồng nhất hơn, đổi lại phải tải khoảng
  200 KB mỗi người. Phim không chạy thì dùng ảnh mặt ma phóng to.

## Luật

Người chơi yêu cầu "thật khó" (23/12). Các số đổi dần từ lượt đầu tới lượt cuối.

| Mục | Giá trị |
|---|---|
| Lượt mỗi đêm | 14 (23:00 tới 5:00) |
| Người hàng xóm trong đêm | 7 trong 10 |
| Dấu hiệu trong đêm | 4 trong 9, chỉ hiện lúc đầu (8 s); trước lượt 8 đổi một cái (hiện 6 s) |
| Thời gian đi hết hành lang | 4,6 s xuống 3,0 s |
| Ma lộ dấu hiệu trước khi tới cửa | 2,0 s xuống 1,2 s, kèm tiếng "tinh" và đèn nháy một cái |
| Khoảng cách người thật cuối và ma đi sau, một mình | ít nhất 0,90 s xuống 0,60 s |
| Khoảng cách đó, cả bàn | ít nhất 1,5 s xuống 1,1 s |
| Xác suất có ma (từ lượt 3) | 55% lên 85% |
| Lượt có ma phục kích | 6 mỗi đêm, một trong mỗi hai lượt từ lượt 3; 5 kiểu: trần, tường, vũng nước, cửa phòng, tắt đèn |
| Phục kích tới cửa trước người (buộc phải đóng) | 3 trong 6, luôn hiện ra trước mặt người đó; sớm hơn 0,45–0,65 s; không tính vào số bỏ lại. 3 lượt kia hiện ra sau lưng, chờ họ vào rồi đóng |
| Từ lúc phá ra tới cửa, một mình / cả bàn | 1,9 s xuống 1,3 s / 2,6 s xuống 2,0 s |
| Người bị nhốt ở ngoài | thấy họ bị bắt bởi chính thứ đang ở hành lang (thêm 2,6 s), lượt kế quay về thành ma không dấu hiệu |
| Người bỏ lại được phép | 2; người thứ 3 là chết |
| Tự đóng khi mọi người đã vào | 3 s |
| Thang đi giữa hai lượt | 3,2 s, xa nhất 3 tầng; ma đập kính thì thêm 0,7 s |
| Cú hù giữa tầng | 75% mỗi lần đi, 40% nếu vừa có ma đập kính, tối đa 4 mỗi đêm; không có khi vừa có người bị bắt hoặc sắp đổi dấu hiệu |
| Cả bàn mất mạng hết | dừng đồng hồ, hủy sau 45 s |

Lượt đầu chỉ có người thật, lượt hai chắc chắn có một con ma đi sau. Đêm nào cũng cứu hết được nếu không bấm sai.

### Một lượt, từng bước (làm lại 23/12, sau khi người chơi báo chết mà không hiểu vì sao)

1. Cửa mở. Hàng xóm đi trước; nhiều nhất một con ma, luôn đi sau cùng.
2. Ma lộ dấu hiệu, hoặc có thứ phá ra. Trước mặt người kia thì đóng ngay, sau lưng thì chờ họ vào.
3. Bấm Đóng. Tính theo lúc bấm trên màn hình người chơi: trình duyệt gửi kèm giờ bấm, máy chủ tin tối đa 0,7 s
   và chỉ chốt chuyện xảy ra ở cửa sau 0,7 s đó. Sửa mã để gian lận cũng chỉ lợi được chừng ấy.
4. Ai còn cách cửa không quá 0,25 s vẫn vào kịp. Khoảng này luôn nhỏ hơn khoảng hở trước con ma.
5. Một dòng chữ nói lượt đó ra sao. Chết thì nói con nào, dấu hiệu gì, vì sao vào được, bấm trễ bao nhiêu, lần sau làm gì.

Hai đêm đầu trên mỗi máy có dòng nhắc phải làm gì ở từng bước.

### Chuyển động (làm lại 24/12, sau khi người chơi báo hình không mượt)

Quay từng khung hình cho thấy tốc độ khung hình vẫn đủ, cái giật nằm ở chuyển động và ở lúc cửa mở.

- Mọi vị trí là hàm của thời gian trong `lift-motion.js`: không nhảy cóc, tới cửa đúng giờ máy chủ tính, bước chân khớp quãng đường.
- Bước đi 16 khung (trước là 6), chạy 12, hoảng sợ 20, hai con ma phục kích 12.
- Người có phản ứng: ma phá ra sau lưng thì giật mình rồi chạy vào thang, chắn phía trước thì khựng lại và lùi. Vào thang là bước qua cạnh người chơi, không mờ dần.
- Ma lao tới, đập kính, mặt áp lên kính và ở đó tới khi thang chạy. Thang chạy thì cả tầng trôi đi, đúng chiều và đúng số tầng.
- Rung và đèn chớp tắt dần theo nhịp, không còn ngẫu nhiên mỗi khung.
- Hình giải nén ở luồng riêng (`lift-unpack.js`), phim tạo sau khi cửa mở xong: trên máy giả lập chậm 4 lần, số khung quá 100 ms trong một đêm từ 19 xuống 0.

## Phần để dành

Chat thoại, chơi với máy, nhiều tòa nhà, đổi đồ nhân vật.
