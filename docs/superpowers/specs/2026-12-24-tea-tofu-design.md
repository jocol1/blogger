# Đậu phụ né dao

Trò mới của quán, lấy ý "miếng đậu phụ né dao" từ Zangeki Tofu (斬撃豆腐, くまお, 12/2026). Chỉ lấy ý tưởng né dao.
Tên, nhân vật, các đoạn đường, hình, tiếng và kiểu chơi cả bàn đều làm mới.

**Đã duyệt 24/12.** Người chơi chọn: chơi một mình và cả bàn; 3D, cắt thật; hài, căng, thật khó.

## Cách chơi

Bạn là miếng đậu trốn khỏi chảo dầu của cô bán bún đậu. Miếng đậu tự trượt 3 mét trên thớt, bạn chỉ vuốt sang trái
hoặc phải để né dao (máy tính: chuột hoặc phím mũi tên, A/D). Một lượt khoảng 55 giây.

- Vạch sáng hiện trước, rồi dao chém đúng vạch đó. Vạch cắt qua miếng đậu ở đâu thì đậu đứt ở đó, **phần nhỏ hơn rơi ra**.
- Số to trên màn hình là phần trăm đậu còn lại. Dưới 10% là thành đậu rán mắm tôm.
- Tới cuối thớt thì miếng đậu húc đổ bát mắm tôm vào cô bán hàng. Điểm là phần trăm còn lại.

| Đoạn | Có gì |
|---|---|
| 0–60 cm | Dao phay chém từng nhát, có vạch báo rõ |
| 60–120 cm | Hai dao chém chéo nhau |
| 120–180 cm | Kéo khép từ hai bên, chừa một khe hẹp |
| 180–240 cm | Tắt đèn: vạch hiện rồi mất, phải nhớ chỗ và nghe tiếng dao |
| 240–300 cm | Băm liên tục, khe hở chạy qua lại |

Báo trước từ 0,9 giây ở đầu xuống 0,45 giây ở cuối. Lần nào cũng có đường né sạch 100%. Thua thì nói rõ nhát nào
lấy mất bao nhiêu. Luyện lại được từ đoạn vừa thua, lượt luyện không tính điểm.

## Cả bàn (2–8 người)

- Mỗi vòng một người cầm dao, những người còn lại là đậu trên cùng một thớt. Các miếng đậu đi xuyên qua nhau.
- Người cầm dao vuốt một đường trên thớt là chém đường đó sau 0,8 giây. Mỗi nhát nghỉ 0,9 giây. Có thêm hai đòn hồi lâu:
  **Băm ô** (12 giây) và **Chém tắt đèn** (15 giây).
- Đậu được điểm bằng phần trăm còn lại. Người cầm dao được điểm bằng phần trăm trung bình đã cắt mất.
- Hết vòng thì đổi người cầm dao. 2–4 người thì ai cũng được cầm một lần; 5–8 người thì chơi 4 vòng, bốc thăm.
- Ai rời bàn giữa chừng thì miếng đậu đó biến mất. Người cầm dao rời thì bỏ vòng đó.

## Cách làm

Ba cách đã cân nhắc cho lượt một mình:

- **Máy người chơi tự tính, máy chủ chơi lại để kiểm (chọn).** Không phụ thuộc mạng nên không giật, không thua oan.
  Máy chủ giao mã đêm, cuối lượt nhận lại đường vuốt, tự chơi lại đúng đường đó rồi mới ghi điểm.
- Máy chủ tính trực tiếp như trò thang máy: chắc hơn, nhưng mạng chậm là thấy trễ khi vuốt.
- Tin điểm máy người chơi gửi lên: nhanh nhất nhưng ai cũng sửa được bảng xếp hạng.

Cách chọn vẫn không chặn được người viết máy tự chơi.

Với cả bàn: máy chủ giữ giờ và các nhát chém. Mỗi máy tự báo miếng đậu của mình ở đâu lúc dao xuống, máy chủ kiểm
theo tốc độ tối đa rồi mới cắt. Mạng trễ tới 0,3 giây vẫn né kịp như nhìn thấy.

- **Cắt thật:** miếng đậu nhìn từ trên là một đa giác, mỗi nhát chia đôi nó theo đường thẳng. Máy chủ và trình duyệt dùng
  chung một file luật nên luôn ra cùng số phần trăm. Trình duyệt dựng khối 3D từ đa giác đó, mặt cắt mới, miếng rơi có đà.
- **Hình:** Three.js quán đang có. Miếng đậu có mặt mũi, càng mất miếng càng hoảng. Cô bán hàng vẽ nét anime, render bằng
  Blender trên máy này, 4 dáng (chờ, chém, giật mình, cười), tối đa 1,5 MB. Không tải thêm gì.
- **Tiếng:** tự tổng hợp: dao xuống thớt, vạch báo lệch trái/phải theo vị trí, đậu rơi, chảo dầu. Có nút tắt.
- **Chuyển động:** mọi vị trí là hàm của thời gian, có test bắt lỗi nhảy cóc, như bản thang máy mới.

File mới: `public/tea/tofu-rules.js` (dùng chung), `tofu-ui.js`, `tofu-sound.js`, `tofu-words.js`, `tofu.css`;
`features/tea/tofu.js` (ván cả bàn), `features/tea/tofu-scores.js`. Nối vào sảnh, lời mời, `service.js`, `routes.js` theo đúng
cách trò thang máy đang làm. Điểm chỉ ghi Firestore một lần khi hết lượt: `tea_tofu_scores`, `tea_tofu_meta`.
Mỗi người chỉ ở trong một trò: không vừa đấu trường, vừa thang máy, vừa đậu phụ.

## Kiểm tra

- 1.000 lượt sinh ngẫu nhiên, lượt nào cũng có đường né sạch với tốc độ vuốt cho phép.
- Cắt đa giác: tổng diện tích hai phần bằng diện tích cũ. Máy chủ chơi lại ra đúng số của trình duyệt. Đường vuốt bịa bị từ chối.
- Trình duyệt: một lượt trọn vẹn, thua, cả bàn hai người đổi dao, mạng trễ nửa giây, máy chậm 4 lần; quay từng khung như
  trò thang máy. Xem ở 667×375, 844×390 và 1280×800.
- Độ vui, độ khó và độ mượt trên điện thoại thật cần bạn thử.

## Không làm đợt này

Ghép người lạ ngoài bàn, máy cầm dao trong ván cả bàn, đồ trang trí cho miếng đậu.
