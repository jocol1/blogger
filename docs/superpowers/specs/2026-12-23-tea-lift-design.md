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
| Thời gian đi hết hành lang | 4,4 s xuống 2,6 s |
| Ma lộ dấu hiệu trước khi tới cửa | 1,7 s xuống 0,8 s |
| Khoảng cách người thật cuối và ma đi sau, một mình | ít nhất 0,70 s xuống 0,42 s |
| Khoảng cách đó, cả bàn | ít nhất 1,3 s xuống 0,9 s |
| Xác suất có ma (từ lượt 3) | 55% lên 85% |
| Lượt có ma phục kích | 6 mỗi đêm, một trong mỗi hai lượt từ lượt 3; 5 kiểu: trần, tường, vũng nước, cửa phòng, tắt đèn |
| Phục kích tới cửa trước người (buộc phải đóng) | 3 trong 6; sớm hơn người 0,45–0,65 s; không tính vào số bỏ lại |
| Từ lúc phá ra tới cửa, một mình / cả bàn | 1,7 s xuống 1,05 s / 2,4 s xuống 1,75 s |
| Người bị nhốt ở ngoài | thấy họ bị bắt (thêm 1,8 s), lượt kế quay về thành ma không dấu hiệu |
| Người bỏ lại được phép | 2; người thứ 3 là chết |
| Tự đóng khi mọi người đã vào | 3 s |
| Cú hù giữa tầng | 40% mỗi lần đi, tối đa 4 mỗi đêm |
| Cả bàn mất mạng hết | dừng đồng hồ, hủy sau 45 s |

Lượt đầu chỉ có người thật, lượt hai chắc chắn có một con ma đi sau. Đêm nào cũng cứu hết được nếu không bấm sai.
Mức sàn 0,42 s là chỗ điện thoại mạng chậm vẫn kịp phản ứng.

## Phần để dành

Chat thoại, chơi với máy, nhiều tòa nhà, đổi đồ nhân vật.
