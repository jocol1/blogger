# Locly Pixel Tea Café / Tiệm game trà sữa

Ứng dụng Express dùng Firebase Admin và Firestore. Trang chính `/` chuyển tới **Pixel Tea Café** ở `/tra-da`. Khi `PAYMENT_PAGE_ONLY=true` (mặc định), quán cùng `/xin-tien`, `/ai` và `/party` vẫn hoạt động; phần blog cũ còn trong mã nguồn nhưng tạm trả về 404. `/an-xin` và `/tra-tien` chuyển hướng sang `/xin-tien`.

## Len Ơi

Mở `/len` để chọn mẫu hoặc tạo ảnh len, tìm thợ và theo dõi đơn. Trang này hoạt động cả khi `PAYMENT_PAGE_ONLY=true`. Xem [cấu hình AI, thanh toán và quy trình chạy thử](docs/len.md).

## Chạy local

**Sảnh bàn (PWA v88):** quán có chín trò: **Cờ tướng**, **Tiến lên miền Nam**, **Đấu trường trà đá**, **Ca đêm nhà B7** (thang máy kinh dị), **Đậu phụ né dao**, **Lạc với hạt dưa**, **Gắp đồ trôi**, **Đổ đèo ghế nhựa** và **Ném đá hàng xóm**. Bấm "Mở bàn" sau khi ngồi ra sảnh toàn màn hình với chín ô trò, người đang ngồi cùng bàn, Chơi nhanh (nhớ trò gần nhất), ngăn kéo Trò chuyện và nút Gọi món. Ván cờ tướng và tiến lên chỉ bắt đầu từ lời mời được người cùng bàn đồng ý; không có máy chơi cùng. Bàn đang chơi hiện thẻ nhỏ (icon trò và số người) trong quán; dữ liệu này (`tableActivity`) nằm trong bộ nhớ, hết hạn sau 5 phút không có cập nhật. Người chơi cờ tướng đã xếp hạng có chấm màu theo danh hiệu và 🔥 khi thắng liền từ 3 ván cạnh tên. Vẽ đoán, Pha chế, Đố vui, Tính nhẩm, Quy luật, Lật bộ ba, Oẳn tù tì, Bài đổi màu, Bài cào và Poker đã gỡ; API cũ trả `410 game_removed`, dữ liệu ván cũ trong Firestore được giữ nguyên.

**Ca đêm nhà B7 (PWA v80):** bạn trực thang máy một khu tập thể từ 23 giờ tới 5 giờ sáng, 14 lượt gọi thang. Cửa mở, người đi từ cuối hành lang lại; đóng cửa trước khi thứ không phải người bước vào. Mỗi đêm có bốn dấu hiệu nhận ma rút từ chín, chỉ hiện một lần lúc đầu; trước lượt 8 đổi một cái. Ma mang mặt người thường cho tới khi lại gần, và đêm càng khuya người đi càng nhanh, khoảng hở càng hẹp. Bảy người hàng xóm rút từ mười. Ai bị bỏ lại sẽ quay về thành ma không có dấu hiệu gì, phải nhớ mặt; bỏ lại người thứ ba là chết. Mỗi đêm có sáu lượt ma phục kích (bò trên trần, men tường, trồi lên từ vũng nước, phá cửa phòng, tắt đèn rồi hiện ra); ba lượt nó hiện ra sau lưng người ta (chờ họ vào rồi đóng), ba lượt nó hiện ra trước mặt và chắc chắn tới trước, phải đóng cửa nhốt người ta lại, xem họ bị bắt, và lượt sau họ quay về thành ma. Những người này không tính vào số bỏ lại. Lệnh Đóng tính theo lúc bấm trên máy người chơi (bù trễ mạng tối đa 0,7 s), ai còn cách cửa không quá 0,25 s vẫn kịp vào; sau mỗi lượt có một dòng nói kết quả, và lúc chết nói rõ con nào, vì sao, bấm trễ bao nhiêu. Để lọt một con ma là chết và xem cảnh bị giết. Cửa thang bằng kính: đóng kịp trước mặt ma thì nó lao tới đập vào kính, để lại vết tay và vết nứt. Hàng xóm phản ứng với thứ phá ra: nó ở sau lưng thì họ giật mình rồi chạy vào thang, nó chắn phía trước thì họ khựng lại và lùi; ai bị nhốt ở ngoài bị chính con ma đang ở hành lang bắt, những người còn lại quay đầu chạy. Giữa hai lượt thang chỉ đi tối đa ba tầng, nhìn thấy các tầng trôi qua kính, và số tầng chạy đúng chiều lên hay xuống. Chơi một mình (một nút) hoặc rủ cả bàn (chung một thang, quá nửa số người chọn Đóng thì cửa đóng). Trò có hù bất ngờ: có màn cảnh báo, nút **Giảm hù** (tự bật khi máy đặt giảm chuyển động) và nút tắt tiếng. Vị trí của mọi người và ma theo thời gian tính trong `public/tea/lift-motion.js` (không vẽ gì, có test bắt lỗi nhảy cóc); `lift-ui.js` chỉ vẽ, còn `lift-unpack.js` giải nén hình ở luồng riêng để lúc cửa mở không bị khựng. Luật ở `features/tea/lift.js`, máy chủ phân xử theo giờ máy chủ và không gửi cho trình duyệt biết ai là ma; điểm ghi một lần khi hết ván vào `tea_lift_scores`, `tea_lift_meta/leaderboard`. Hình và phim trong `public/tea/lift/` chỉ tải khi mở trò và không đi qua service worker; render lại bằng `tools/lift-art/` (xem README ở đó). Thử trong trình duyệt: `node tests/preview.js` rồi chạy `tests/browser/tea-lift.js` bằng Playwright; `tests/browser/tea-lift-film.js` quay từng cảnh thành dải khung hình trong `output/film-*.png` và báo chỗ hình đổi đột ngột.
- `tea_tofu_scores`, `tea_tofu_meta` (bảng điểm của trò đậu phụ né dao)
- `tea_nuts_scores`, `tea_nuts_meta` (bảng điểm của trò lạc với hạt dưa)

**Đậu phụ né dao (PWA v81):** bạn là miếng đậu tự trượt 3 mét trên thớt, vuốt trái phải để né dao; bị chém qua đâu thì mất phần nhỏ hơn ở đó, còn dưới 10% là thua. Chơi một mình khoảng 55 giây, 5 đoạn khó dần; máy người chơi tự tính, cuối lượt máy chủ chơi lại đúng đường vuốt (`public/tea/tofu-rules.js` dùng chung) rồi mới ghi điểm. Cả bàn 2–8 người: một người cầm dao, số còn lại là đậu, hết vòng đổi người. Luật ở `features/tea/tofu*.js`, hình 3D ở `public/tea/tofu-scene.js`, thiết kế ở `docs/superpowers/specs/2026-12-24-tea-tofu-design.md`, kịch bản thử `tests/browser/tea-tofu.js`.

**Đổ đèo ghế nhựa (PWA v84)** — Giữ nửa trái hoặc phải màn hình, phím mũi tên hoặc A/D để lái. Đường đèo dài 1.040 m qua dốc thẳng, cua tay áo, sương mù và chợ. Cả hai ghế và dây dài 2 m đều phải lọt qua vật cản. Dây đi qua ổ gà được. Ngã làm mất đà và mất 1,5 giây, ngã lần thứ ba thì hết lượt. Chơi một mình hoặc lẻ người sẽ đi với bác xe ôm ngủ gật. Cùng bàn 2–8 người chia cặp theo thứ tự tham gia. Cặp về trước thắng, về cùng bước 20 ms thì đồng thắng. Nếu tất cả ngã ba lần thì không có người thắng.

Trình duyệt và máy chủ dùng chung `public/tea/downhill-rules.js`. Máy chủ phát lại lượt chơi đơn, lưu thời gian tốt nhất hoặc quãng đường xa nhất nếu chưa từng về đích. Khi đua, máy chủ chờ thao tác tối đa 360 ms trước khi xác nhận va chạm. Dữ liệu lưu cuối ván trong `tea_downhill_scores` và `tea_downhill_meta`. Kiểm tra bằng `node --test tests/tea-downhill.test.js`. Kịch bản Chrome ở `tests/browser/tea-downhill.js` dùng máy chủ thử nghiệm `node tests/preview.js`.

**Gắp đồ trôi (PWA v83)** — Chạm đón đầu món trên máng tre. Đũa khép sau 0,15 giây. Gắp đúng phiếu trong 75 giây, gắp nhầm hoặc để trôi ba món cần thì mất một tim. Từ giây 35 có hai máng ngược chiều. Chơi cùng bàn (2–8 người) dùng chung dòng nước. Hai người gắp cùng món trong 0,4 giây thì bấm đua 2 giây, hòa thì người chạm trước được món. Máy chủ chờ tối đa 0,35 giây cho thao tác đến chậm. Luật dùng chung ở `public/tea/chopsticks-rules.js`, bảng điểm ở `tea_chopsticks_scores` và `tea_chopsticks_meta`.

**Lạc với hạt dưa (PWA v82):** chạm đúng hạt trên mẹt để xếp theo thứ tự cô Ba đòi. Hạn cho mỗi hạt giảm từ 1,6 xuống 0,55 giây, cứ 11,5 giây cô đổi ý một lần, về sau có lẫn hạt điều và sỏi; bị mắng ba lần là bị đuổi. Điểm là số hạt xếp được. Cả bàn 2–8 người có cùng một dãy hạt, ai trụ cuối cùng thì thắng, đúng 10 hạt liền thì ném vỏ lạc che mẹt người đang dẫn đầu. Luật ở `public/tea/nuts-rules.js`, trình duyệt và máy chủ dùng chung: mỗi lần chạm tính theo lúc chạm, máy chủ chơi lại rồi mới ghi điểm.

**Chơi cùng bàn:** ngồi chung bàn, mở một trò và bấm **Rủ cả bàn**. Khi có người cùng bàn, đây là nút chính của màn hình bắt đầu. Nút tự cập nhật khi có người ngồi thêm hoặc rời bàn. Nếu có nhiều bạn, chọn những người muốn mời, chờ họ bấm **Chơi luôn**, rồi bấm **Bắt đầu**. Những người nhận lời sẽ vào cùng một ván. Chọn **Chơi một mình** nếu muốn chơi riêng. Kịch bản kiểm tra luồng mời qua giao diện ở `tests/browser/tea-table-multiplayer.js`.

**Ném đá hàng xóm (PWA v88)** — Đấu máy hoặc hai người cùng bàn, rê chuột để ngắm góc 15–80°, giữ chuột tăng lực 10–100%, thả để ném. Chạm giữ và rê ngón tay trên điện thoại cũng dùng cùng cách điều khiển. Đường ngắm và vòng điểm rơi dùng đúng phép tính của cú ném. Mỗi người có 100 máu. Chọn Spin, Smash hoặc Mochi trước ván. Spin ném xoáy bỏ qua gió (24 sát thương), Smash dùng vợt đập đá nhanh hơn (32 sát thương), Mochi ném sao nổ trong vùng rộng (tối đa 28 sát thương, có thể trúng cả mình). Mỗi người có thêm một chiêu: Spin dùng Xuyên phong đi qua tường (26 sát thương), Smash ném Thiên thạch có vùng nổ (tối đa 36 sát thương), Mochi ném Siêu tân tinh có vùng nổ rộng hơn (tối đa 32 sát thương). Chiêu gốc hồi sau ba lượt ném thường, chiêu mới hồi sau bốn lượt ném thường. Phím 1/2/3 chọn kiểu ném, giữ và thả Space để tích lực, Esc để hủy. Các thẻ hiển thị tên chiêu, mô tả, sát thương và hồi chiêu; mỗi chiêu có hiệu ứng riêng. Cùng bàn có 20 giây cho mỗi lượt, hết giờ sẽ mất lượt. Sau 40 lượt so máu còn lại. Máy chủ phân xử cú ném và phát lại ván đấu máy trước khi lưu bảng điểm `tea_stones_scores` / `tea_stones_meta`. Hình render từ ba rig Blender người dùng cung cấp. Xem `tools/stone-art/README.md` để dựng lại. Kiểm tra luật bằng `node --test tests/tea-stones.test.js`, thử giữ/thả chuột, cảm ứng và ván hai người bằng `tests/browser/tea-stones-controls.js`; thử ván đơn trọn vẹn bằng `tests/browser/tea-stones.js` với máy chủ `tests/preview.js`.

**Phần chung của các trò nhỏ:** `features/tea/arcade.js` (ván một mình, ván cả bàn, mời, rời bàn), `arcade-scores.js` (bảng điểm), `public/tea/arcade-ui.js`, `arcade-scene.js`, `arcade-sound.js`, `arcade-words.js`, `arcade.css`. Trò mới chỉ cần file luật, file dịch vụ và phần hình, tiếng, chữ của riêng nó, theo mẫu `nuts*`.

**Cờ tướng tại bàn (PWA v49):** ngồi cùng bàn → Trò chơi → Cờ tướng. Đánh với bạn cùng bàn (60 giây/nước, người khác xem được). Luật đầy đủ nằm trong `public/tea/xiangqi-rules.js`, dùng chung cho server và trình duyệt: cản chân mã, mắt tượng, pháo, hai tướng không đối mặt, chiếu hết hoặc hết nước đều thua; hòa khi lặp thế ba lần hoặc 120 nước không ăn quân (chưa có luật cấm trường chiếu). Có điểm hạng Elo, danh hiệu, chuỗi thắng và bảng vàng (`tea_xiangqi_ratings`, `tea_xiangqi_meta/leaderboard`, API `GET /api/tea/xiangqi/leaderboard`); điểm tính một lần trong chính transaction kết thúc ván. Có hiệu ứng ăn quân/chiếu, âm thanh WebAudio tắt được, biểu cảm cố định, kéo thả hoặc chạm hai lần, luôn thấy trọn bàn cờ trên điện thoại ngang.

**Đơn hàng dân làng (PWA v45):** trong nông trại, mở Bản đồ → Bảng đơn dân làng → Tới đây, rồi bấm Tương tác/E. Bảng chỉ mở khi chủ động tương tác. Mỗi ngày có ba đơn rau/cá/trứng, đổi lúc 00:00 giờ Việt Nam; mỗi đơn được giao một lần mỗi nông trại. Đồ bị trừ khỏi giỏ, nhận vàng nông trại bằng 150% giá bán thường (làm tròn lên), không đụng tới xu trả phí. Không cần nhận đơn trước, không có phạt khi bỏ qua. Tab Cột mốc giữ nhiệm vụ cũ. `orders` trong phản hồi farm do server tạo; `deliverOrder` nhận `orderId` và `requestId`, kiểm tra ngày trong transaction và ghi trừ đồ/cộng vàng/biên nhận nguyên tử. Retry thành công vẫn an toàn qua ngày mới; mã đơn đã hết hạn chưa giao bị từ chối. Chỉ lưu danh sách tối đa ba đơn hoàn thành của ngày gần nhất và tổng số lượt giao. Kiểm thử: `tests/tea-farm-orders.test.js`, `tests/browser/tea-farm-orders.js`.

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Mở `http://localhost:3000/tra-da`. Không commit `.env`, thư mục `data/`, `uploads/` hoặc thông tin Firebase thật.

## Pixel Tea Café — `/tra-da`

Menu quán mặc định đóng trên máy tính và điện thoại, kể cả khi tải lại. Đi tới ghế và bấm **Ngồi**, sau đó bấm **Mở bàn / E** để gọi món, chat hoặc chọn trò chơi. Nút Ngồi/Đứng dùng chung vị trí ở góc phải vùng quán. Đến gần mặt trước quầy có **Xem thực đơn / E**; chỉ xem giá, muốn đặt món vẫn cần ngồi. Đóng bảng bằng × hoặc Escape; rời quầy/đứng dậy cũng đóng bảng. Menu mở cạnh vùng quán, không phủ lên nhân vật; ô chat và nút gửi giữ trong khung, thách đấu nằm trong mục gấp mở. **Về quán** từ trò chơi đóng bảng và trả lại bản đồ; có thể mở bàn để xem lại ván đang chạy, đồng hồ server vẫn tiếp tục.


### Bảng giá siêu thị (PWA v64, trang `/gia`)

Trên tường quán, bên trái quầy trà, có tấm bảng phấn **BẢNG GIÁ**. Đi tới trước bảng (không cần ngồi) rồi bấm **Xem bảng giá / E** để mở bảng so sánh giá **71 mặt hàng** giữa **WinMart, Co.op Online, Kingfoodmart, LOTTE Mart** (tự động) và **Bách Hóa Xanh** (tham khảo), chia 6 nhóm: thịt/trứng/cá/đậu hũ/xúc xích, rau củ và trái cây, gạo/nếp/bún/đậu/mì gói, gia vị (cả tiêu, dầu hào, giấm, tương cà, mayonnaise, nước cốt dừa), sữa và đồ uống, đồ dùng gia đình (bột giặt, nước giặt, nước xả, giấy vệ sinh, kem đánh răng, nước rửa chén, nước lau sàn). Bảng có ô tìm kiếm (không cần gõ dấu), thẻ bật/tắt từng siêu thị, mỗi trang 10 sản phẩm; mỗi ô là giá trên kg/lít/quả/cuộn của gói rẻ nhất còn hàng (di chuột để xem tên, quy cách, giá gói), ô rẻ nhất tô xanh. Món nào một nơi không có hoặc hết hàng thì hiện "—".

**Giỏ hàng:** bấm **+** cạnh món để thêm vào giỏ. Giỏ và các siêu thị đang chọn được nhớ trên máy người xem. Giỏ so **tổng của cả giỏ ở từng siêu thị** (mỗi món 1 đơn vị) vì người ta thường mua ở một nơi: siêu thị đủ món xếp trước, rẻ nhất được tô xanh, nơi khác ghi chênh lệch "+…đ" và món còn thiếu. **Xuất ảnh** vẽ bảng giỏ hàng thành file PNG ngay trên trình duyệt (canvas, không gửi đi đâu). Nút **Tải CSV** vẫn xuất toàn bộ bảng. Đầu bảng ghi "Tự cập nhật lúc 8:00 sáng mỗi ngày" kèm giờ cập nhật gần nhất. Mỗi giá có **ảnh sản phẩm thu nhỏ** (cả trong ảnh xuất giỏ hàng), lấy từ trường ảnh mà API của từng siêu thị trả về và chuyển qua `GET /api/tea/prices/img?u=…`. Server chỉ nhận ảnh đang có trong bảng giá hiện tại (không thành proxy mở), tối đa 1,5MB, cache 1 ngày; CSP của trang vẫn chỉ cho phép `self`. BHX chưa có ảnh vì định dạng snapshot chưa có cột ảnh; vài ảnh gốc của WinMart nặng gần 5MB nên bị bỏ qua.

**Trang riêng `/gia`** (không cần vào game, `/so-sanh-gia` chuyển về đây): cùng bảng giá như trong quán nên gửi link cho ai cũng mở được ngay; nút "Vào quán trà đá" kéo khách sang game. Thẻ xem trước khi dán link (Open Graph, ảnh `public/tea/og-prices.png`) có sẵn câu kết luận của ngày, ví dụ "Hôm nay giỏ cơ bản 10 món rẻ nhất ở Co.op Online: 215.000đ"; các giá trị chèn vào đều được escape và máy chủ không tin Host header. Trên điện thoại (dưới 640px) mỗi món là một thẻ thay cho bảng cuộn ngang.

**Mở là thấy kết quả:** đầu trang là "Giỏ cơ bản" 10 món so giữa các siêu thị (chỉ tính món mọi siêu thị đều có giá, để so cùng một rổ) kèm thanh so sánh, rồi **giỏ mẫu một chạm** (giỏ cơ bản, bữa cơm gia đình, đồ ăn sáng, tiệc lẩu, đồ dùng nhà cửa; danh sách `PRESETS` trong `public/tea/prices-cart.js`, có test kiểm tra id đều có trong danh mục), **giảm giá hôm nay** (có ảnh, so giá bán với giá niêm yết) và **rẻ hơn hôm qua**. Mỗi giá có mũi tên ▼/▲ so với lần cập nhật của ngày trước. Có lọc theo nhóm, tìm kiếm, thanh giỏ dính đáy màn hình ("N món · rẻ nhất: …"), và nút **Chia sẻ** tạo link `/gia?gio=id,id,…` (mở link là nạp đúng giỏ; chỉ nhận id có trong danh mục).

**Lưu giá và so hôm qua:** giá mới nhất được lưu vào Firestore, document `tea_prices/latest` (một chuỗi JSON, khoảng vài trăm KB). Khi máy chủ khởi động lại, bảng có giá ngay thay vì "Đang lấy giá…" vài phút; nếu bản đã lưu cũ hơn lần 8h gần nhất (hoặc danh mục đã đổi) thì giá mới được lấy ở nền. Bản giá chứa `baseline`: giá của ngày trước (theo giờ Việt Nam) dùng để tính mũi tên; khởi động lại trong ngày không làm mất mốc đó. Mũi tên chỉ có từ ngày thứ hai sau khi triển khai, và so giá rẻ nhất của món (có thể là sản phẩm khác nhau giữa hai ngày). Lỗi đọc hoặc ghi Firestore chỉ ghi log, bảng vẫn chạy.

**Bảng giá ngay khi vào quán:** tấm bảng phấn trên tường được vẽ to (358×136 điểm ảnh, quầy trà thu còn 80% để nhường chỗ) và hiện luôn giỏ cơ bản rẻ nhất hôm nay: logo, tên, thanh so sánh và giá từng siêu thị, lấy từ `/api/tea/prices` khi vào quán rồi làm mới mỗi 10 phút (15 giây khi còn siêu thị đang cập nhật). Camera mặc định vừa khung cả quán ("100%" = thấy trọn quán, cỡ nhỏ nhất 60%); với màn hình nhỏ, 3,6 giây đầu camera nhìn vào bảng rồi mới lướt xuống chỗ nhân vật (bấm hoặc di chuyển để bỏ qua). Tường (bảng và quầy) là vùng chặn đi lại; đứng trước bảng thì hiện nút **Xem bảng giá · E**. Trên màn hình rộng, ô trạng thái kết nối và dòng gợi ý phím nằm ở dưới đường để không che bảng.

**Chịu tải đông người:** mọi thứ khách hay gọi được chuẩn bị một lần cho mỗi bản giá (bản giá chỉ đổi một lần mỗi ngày) nên phục vụ chỉ là đọc bộ nhớ. `/api/tea/prices` trả sẵn buffer JSON (đã bỏ các trường nội bộ `baseline`, `catalogKey`, `hasErrors`) kèm `ETag` và `Cache-Control: public, max-age=30, stale-while-revalidate=120`; trình duyệt hỏi lại bằng `If-None-Match` nên thường chỉ nhận `304` rỗng. CSV và đoạn mô tả của `/gia` cũng tính một lần mỗi bản giá, file HTML của `/gia` đọc một lần ở production. Trong lúc bản giá đầu tiên chưa có, API trả `202` kèm `Retry-After: 5` và trình duyệt hỏi lại sau 4–7 giây (ngẫu nhiên để không dồn cùng lúc). Đo trên máy dev với 100 người gọi song song, 0 lỗi: JSON giá khoảng 5.400 yêu cầu/giây, `/gia` khoảng 3.500, CSV khoảng 4.300.

**Ảnh sản phẩm** (`features/tea/price-images.js`) là phần nặng nhất nên được xử lý riêng: ảnh gốc của siêu thị có cái tới gần 5MB trong khi bảng chỉ hiện 34–64px. Mỗi ảnh được tải một lần, thu nhỏ bằng `sharp` thành WebP tối đa 96×96 (đo thật 0,5–3,5KB), giữ trong bộ nhớ (tối đa 1.000 ảnh hoặc 24MB, loại ảnh ít dùng nhất trước, hết hạn sau 24 giờ), nhiều người xin cùng ảnh cùng lúc chỉ tải một lần, tối đa 4 ảnh được tải/thu nhỏ song song, ảnh lỗi được nhớ 10 phút để không bị thử lại mỗi lượt xem. Trình duyệt giữ ảnh 1 ngày (`immutable`, có ETag). Vì vậy 245 ảnh của cả bảng chiếm chưa tới 1MB bộ nhớ và các siêu thị chỉ bị gọi một lần mỗi ngày cho mỗi ảnh. Vẫn chỉ phục vụ ảnh có trong bản giá hiện tại (không thành proxy mở). Domain đi qua Cloudflare của Render (`cf-cache-status: DYNAMIC`, không cache ở rìa) nên phần chịu tải đều nằm ở máy chủ gốc; Cloudflare nén brotli giúp phần JSON.

**Lấy giá nhanh và không bị một siêu thị kéo chậm:** mỗi siêu thị được hỏi 3 mặt hàng cùng lúc (các siêu thị chạy song song với nhau), mỗi yêu cầu chờ tối đa 7 giây và thử lại 1 lần. Nếu một siêu thị im lặng 6 lần liên tiếp hoặc quá 150 giây thì phần còn lại của siêu thị đó dùng giá hôm qua (đánh dấu cũ) và bảng vẫn hoàn tất. Bảng được đăng ngay khi từng siêu thị xong: siêu thị chưa xong hiện giá cũ hoặc "Đang cập nhật…", đầu trang ghi "Đang lấy nốt giá …" và trang tự hỏi lại mỗi 10–14 giây (chỉ vẽ lại khi dữ liệu đổi, giữ nguyên vị trí cuộn). Chỉ bản đầy đủ mới được lưu vào Firestore.

**Ngày giờ đồng bộ:** đầu trang ghi "Giá đồng bộ lúc 08:03 11/11/2026 · 3 giờ trước" (luôn theo giờ Việt Nam, dù máy xem đặt múi giờ nào), quá 26 giờ thì chuyển cam và cảnh báo giá có thể đã cũ. Thẻ kết quả, câu chia sẻ, ảnh xuất giỏ hàng và đoạn mô tả khi dán link đều ghi "Giá lúc …"; chân trang liệt kê giờ lấy giá từng siêu thị.

- Nguồn tự động: API tìm kiếm công khai mà chính website WinMart (`api-crownx.winmart.vn`, cửa hàng 1535), Co.op Online (`discovery.tekoapis.com`, terminal 26607) Kingfoodmart (`onelife-api.kingfoodmart.com/v1/products/search`, header `x-ol-tenant: kingfood`) và LOTTE Mart (`www.lottemart.vn/v1/p/mart/es/vi_nsg/products/search`, cửa hàng Nam Sài Gòn, body `{"where":{"query":...}}`) đang dùng, gọi từ server. Link sản phẩm Kingfoodmart trỏ về trang tìm kiếm theo tên vì kết quả tìm kiếm không có đường dẫn trang sản phẩm. MM Mega Market và GO! chưa tích hợp được nếu không lách chặn: robots.txt của MM cấm bot gọi `/graphql`, `/rest/`, `/api/` và trang tìm kiếm, còn trang sản phẩm của MM không có giá trong HTML. API của GO! (`sieuthi-go.vn/api/...`) trả 403 cho request tự giới thiệu là bot, API tìm kiếm của GO! đòi token và chữ ký theo phiên, và JSON-LD trên trang sản phẩm của GO! chỉ là chỗ trống (giá 0).
- Giá là **giá online của cửa hàng mặc định** từng website, có thể khác giá tại quầy hoặc theo khu vực.
- Danh mục, từ khóa và bộ lọc nằm trong `features/tea/grocery-catalog.js`. Mỗi món có `must`/`not` để loại hàng na ná (cháo cà rốt, tương cà chua, dầu gội…) và khoảng quy cách hợp lý (sữa 1 lít, dầu 1–2 lít…). Món không có hoặc hết hàng được ghi rõ "Không tìm thấy" / "Hết hàng".
- Server lấy giá WinMart/Co.op/Kingfoodmart/LOTTE khi khởi động, rồi **tự cập nhật lúc 8h sáng mỗi ngày theo giờ Việt Nam** (hẹn giờ trong tiến trình; nếu máy chủ ngủ qua 8h thì lượt xem đầu tiên sau đó sẽ tự lấy lại, người xem vẫn thấy giá cũ ngay lập tức). Nếu lần lấy có lỗi thì thử lại sau 5 phút; mất một siêu thị thì vẫn giữ giá lần trước và đánh dấu "dữ liệu cũ". API `GET /api/tea/prices` không bao giờ chờ siêu thị: trả `202` khi chưa có dữ liệu, `GET /api/tea/prices.csv` tải file.

**Bách Hóa Xanh:** server **tự thu thập mỗi sáng 8h** (cùng lượt làm mới giá) bằng `features/tea/bhx-collector.js`, ghi `data/bhx-prices.json` theo đúng schema snapshot dưới đây. Trước lần thu thập đầu tiên, bảng dùng bản mẫu 59 sản phẩm đọc qua trình duyệt ngày 10/11/2026 (`features/tea/snapshots/bhx-public.json`). curl với user-agent mặc định bị 403, nhưng user-agent tự giới thiệu được 200; trình duyệt đọc được giá nhưng chọn khu vực chuyển sang đăng nhập. Khu vực mục tiêu là TP.HCM, **chưa xác minh khu vực giao hàng**. Không gắn các giá này thành giá TP.HCM hoặc giá trực tiếp.

- Cột BHX hiện giá tham khảo và thời điểm thu thập thật. Không tham gia giỏ so sánh/nhãn rẻ hơn khi chưa xác minh vùng hoặc đã cũ. Mặt hàng chưa thu thập không bị ghi là hết hàng. Bản giá quá 24 giờ đánh dấu cũ; quá 7 ngày ẩn số tiền. Khởi động lại/đọc file không thay thời điểm thu thập.
- Bộ thu thập tự động chỉ đọc những gì BHX công bố cho bot và robots.txt cho phép: sitemap `/sitemapnew/sitemap-product*` để lấy URL (không dùng trang tìm kiếm vì robots.txt cấm), rồi JSON-LD schema.org trên trang sản phẩm (`offers.lowPrice` = giá bán, `offers.price` = giá niêm yết, `availability` = còn/hết). Không dùng API nội bộ, cookies hay đăng nhập; mỗi yêu cầu cách 1,2 giây, user-agent ghi rõ tên; gặp mã lỗi HTTP là dừng, không lách. Món nào thuộc danh mục/sitemap nào nằm trong `TARGETS` của file đó. Đo ngày 10/11/2026: 119 yêu cầu, khoảng 2,5 phút, 81 sản phẩm, 20/32 món so sánh được. Giới hạn: snapshot ghi `regionVerified: false` vì trang không cho biết cửa hàng mặc định thuộc khu vực nào; JSON-LD có thể chậm hơn trang (cà rốt: JSON-LD 300g/9.900đ, trang hiện 250g/10.050đ); tiêu đề không ghi khối lượng thì món đó không được so sánh. Thiếu sitemap cho vài món (bắp bò, khoai tây, hành tây, bí đỏ).
- `scripts/bhx-read-page.js` là hàm đọc DOM các thẻ sản phẩm đã mở bình thường trong trình duyệt, không đọc cookies/token hoặc tài khoản. Mở trang bằng website, đợi giá ổn định rồi gọi `readBhxPage()`; gộp theo ID và lưu các hàng theo schema của file mẫu. Dùng thời điểm thu thập thực tế, không lấy quy cách từ URL (slug `1kg` có thể đang bán gói 200g). Chỉ đặt `regionVerified: true, regionLabel: "TP.HCM"` sau khi đã chọn và thấy TP.HCM trên website; không lưu địa chỉ chi tiết trong bản giá.
- `node scripts/bhx-snapshot.js check input.json` kiểm tra file. `node scripts/bhx-snapshot.js csv input.json output.csv` xuất 59 sản phẩm gốc, UTF-8 BOM cho Excel (không ghi đè file có sẵn). `node scripts/bhx-snapshot.js install input.json data/bhx-prices.json` kiểm tra rồi thay file nguyên tử; đặt `BHX_SNAPSHOT_FILE=data/bhx-prices.json`. Server đọc ở lần làm mới tiếp theo hoặc khởi động lại. Không đưa tài khoản/cookies BHX lên server.
- Kiểm thử: `node --test tests/tea-prices.test.js tests/tea-bhx-prices.test.js tests/tea-bhx-collector.test.js`. Bao phủ quy đổi gói khác slug, combo trứng, cá phi lê khác cá cắt khúc, nguồn lỗi, dữ liệu cũ/hết hạn, giỏ ba siêu thị và khu vực chưa xác minh.

PWA cache v39 cập nhật thao tác làm vườn trực tiếp; người đang mở bản cũ dùng nút cập nhật khi chơi xong, không cần cài APK mới. Chạy `tests/browser/tea-cafe-context.js` trên một phiên `node tests/preview.js` mới để kiểm tra menu, gần quầy, ghế, chat, QR giả, trò chơi và sao lưu. `tea-cards-mobile.js`, `tea-brawl-controls.js` và `tea-pwa-landscape.js` kiểm tra hồi quy bố cục/điều khiển. Các kích thước điện thoại là mô phỏng trình duyệt, chưa xác nhận trên thiết bị thật.

### Di chuyển chung cho quán và nông trại

- Điện thoại dùng joystick bên trái, rộng 120px trên màn hình ngang thấp và 128px ở màn hình lớn; núm kéo 52–56px. Máy tính dùng WASD/phím mũi tên. Đã tắt chạm/bấm lên map để tự đi ở cả quán và nông trại. Joystick có vùng chết, tám hướng và pointer capture; thả ngón điều khiển dừng ngay. Tự đi tới gần bàn/luống/chuồng rồi mở bảng bằng nút tương tác.
- Mặc định chạy 225 đơn vị/giây; nút **Đi bộ / Walk** giảm còn 145, Shift tạm đi bộ. Đi chéo chuẩn hóa tốc độ. Hai map dùng chung bước va chạm nhỏ, trượt dọc tường và sprite đi bộ bốn hướng. Ghế, ăn/uống và đánh nhau giữ tư thế riêng.
- Camera bám nhân vật, chặn biên, căn giữa map nhỏ; 75% / 100% / 125% (mặc định 100%), lưu chung thiết bị ở `locly-world-zoom`. Mở bảng hủy bước đi hiện tại; đóng bảng chăm sóc rồi mới tiếp tục di chuyển. Hộp thoại, trò chơi, chuyển ứng dụng và xoay dọc xóa phím giữ. Giảm chuyển động tắt nhún người và độ trễ camera.
- Quán dùng dự đoán tại client và phản hồi server qua `tea:move` v2: `{v:2, seq, samples:[{dx,dy,mode,ms,distance?}]}`, tối đa 20 gói/giây. Server xác nhận `ack, serverNow, x, y, facing, walking, vx, vy`, giới hạn theo thời gian thực và kiểm tra socket đang điều khiển. Mẫu tối đa 50 ms, tổng mỗi gói tối đa 150 ms, ngân sách server tích lũy tối đa 150 ms. Client phát lại phần chưa xác nhận, sửa nhẹ sai lệch nhỏ, dịch về server khi lệch lớn; không ghi Firestore từng bước.
- Người khác nội suy trễ 75 ms, ngoại suy tối đa 150 ms rồi dừng. Mất kết nối xóa input; kết nối lại lấy vị trí server. Tab v1 vẫn dùng nhánh cũ; một kết nối đã dùng v2 không được trộn v1 để tăng tốc. Ví, QR, SePay và API chăm sóc giữ nguyên.
- Kiểm tra: `npm test`, `tests/browser/tea-shared-movement.js`, `tea-movement-network.js`, `tea-cafe-context.js`, `tea-farm-context.js` trên preview cục bộ. Đã mô phỏng 30/60/120 FPS, hai trình duyệt với RTT 100–300 ms, đa chạm, ngắt/kết nối lại, tab thay thế và kích thước 568×320 / 844×390 / tablet / desktop. Đây là mô phỏng Chromium, chưa thử Android/iPhone thật. APK dùng nội dung web nên không cần đóng gói lại; cập nhật PWA khi chơi xong.

### Map 2 — nông trại riêng `/tra-da/farm`

Thanh dụng cụ nhớ lựa chọn dụng cụ và giống trên thiết bị; tới gần cây/con vật sẽ hiện trạng thái và thời gian lớn ngay trên thanh, không tự mở menu. Thu hoạch hiện tên và số lượng vừa thêm vào giỏ theo phản hồi server. Khi mở bảng chăm sóc, nhân vật dừng và không nhận phím/joystick cho tới khi đóng.

**Ô đất nhỏ và cuốc (PWA v44):** ô 40×40, một ô một cây; không chặn bước chân. Viền sáng chọn ô phía trước theo hướng nhìn, không dùng chạm map để chọn/đi. Cuốc miễn phí; ô đã cuốc giữ lại sau thu hoạch. Sáu ô ban đầu và giá mở thêm ô giữ nguyên. `hoe` nhận `slot` và `requestId`, transaction chống xử lý trùng; `plant` trả `farm_untilled` nếu chưa cuốc. Trường `farm.tilled` có cùng số phần tử với `plots`. Save cũ được bổ sung khi đọc/thao tác: ô có cây được đánh dấu đã cuốc, giữ nguyên cây, cycleId, thời hạn và mọi tài sản; ô trống chưa cuốc. Không chuyển thứ tự slot, không cần tác vụ quét toàn bộ database. Tab cũ cần cập nhật trước khi gieo trên ô chưa cuốc. Kiểm thử server: `tests/tea-farm-soil.test.js`.

**Làm vườn trực tiếp:** thanh sáu dụng cụ ở dưới gồm cuốc (1), hạt giống (2), bình tưới (3), thức ăn (4), giỏ (5) và bàn tay (6). Dùng joystick hoặc WASD tới gần mục tiêu, rồi bấm nút hành động hoặc **E** để dùng dụng cụ ngay trên map. Gieo thành công tự cầm bình tưới; chọn lại túi hạt để đổi giống. Bình tưới, thức ăn và giỏ dùng cho đúng trạng thái của cây/con vật; nút gợi ý dụng cụ cần dùng khi chọn sai. **Chi tiết / Shift E** mới mở bảng cũ để xem, mua giống hoặc nâng cấp. Mua vật nuôi vẫn cần bấm xác nhận lựa chọn, không tự trừ vàng khi đi tới chuồng.

Cây hiện năm giai đoạn: hạt, mầm, lá, nụ và trưởng thành; đất tưới đổi màu, bình tưới nằm trên tay nhân vật, thu hoạch hiện sản phẩm. Gà/heo đi lại và nghỉ trong phần chuồng riêng, có kích thước nhỏ/lớn và trứng hiện cạnh gà khi sẵn sàng. Dùng bàn tay để vuốt ve; trái tim là phản hồi hình ảnh, không trừ vàng hoặc tự tạo phần thưởng. Thời gian lớn, giá bán, cây/con vật đang có và quy tắc thu hoạch được giữ nguyên. Thử vòng chơi trực tiếp bằng `tests/browser/tea-farm-soil.js` kiểm tra cuốc–gieo–tưới–thu hoạch–trồng lại bằng điều khiển bàn phím hiện tại.

Nút **Map 2 · My farm / Nông trại** ở quán mở nông trại của chính mã ví hiện tại. Map 1 vẫn là quán chung để gặp nhau, chat và chơi cùng bàn. Sang nông trại sẽ trả ghế và rời ván đang tham gia; món đã mua và ví xu vẫn giữ nguyên. Nút **Về quán** luôn ở đầu màn hình nông trại. Cần tạo nhân vật ở quán trước lần đầu vào map 2.

- Khởi đầu có 120 vàng nông trại, 6 hạt củ cải, 2 cá bảy màu, 6 ô đất, 2 ô cá, 2 chỗ nuôi gà và 2 chỗ nuôi heo. **Vàng chỉ dùng trong nông trại**, không mua bằng tiền, không quy đổi thành xu hoặc tiền thật.
- Củ cải / cà rốt / cà chua / bắp lớn trong 1 / 3 / 10 / 30 phút. Cá bảy màu / cá chép / cá koi lớn trong 2 / 10 / 30 phút. Cuốc ô đất rồi gieo, hoặc thả cá giống, sau đó **tưới / cho ăn một lần** để bắt đầu tính giờ; nước và thức ăn miễn phí. Server giữ mốc lớn, nên đóng trang hoặc khởi động lại server vẫn tiếp tục. Cây/cá không tự héo hoặc chết.
- Thu hoạch vào giỏ, bán lấy vàng, mua giống mới. Mở rộng tối đa 24 luống và 12 ô cá; chi phí hiện trước khi mua. Bồn hoa, đèn vườn, ghế gỗ mua một lần rồi đặt/chuyển giữa 4 góc. Sáu nhiệm vụ có thưởng một lần.
- Map 2000×1400, diện tích gấp 4 bản đầu: vườn nhà, ruộng phía đông, hai ao câu cá, vườn cây nghỉ chân và chợ. Đến gần quầy, thùng hàng, bảng tin hoặc nhà rồi bấm **Tương tác** (phím **E**) để mở cửa hàng, giỏ, nhiệm vụ hoặc trang trí. **Bản đồ** hiện vị trí/camera và 7 điểm đi nhanh miễn phí, gồm khu chuồng gà/heo; mặc định chạy 225 đơn vị/giây, nút **Đi bộ** hoặc giữ Shift giảm xuống 145. Giữ tỉ lệ nhân vật khi khám phá, không thu nhỏ toàn bộ map. Các ô mới mở bằng nâng cấp vàng nông trại; không thay thế cây/cá cũ, không cần migration.
- Mở **Tiện ích khác** trong bảng chăm sóc để nâng cấp; khi có từ hai ô phù hợp, có thể tưới/cho ăn/thu hoạch/bắt cá hàng loạt. Mỗi thao tác gửi danh sách ô và `cycleId` hiện tại, server xác minh và ghi nguyên tử cùng biên nhận; một ô thay đổi thì từ chối cả lượt để tải lại. **Bán cả giỏ** xác nhận tổng giá trước, chỉ bán đúng danh sách số lượng đã gửi với giá từ server. Các tiện ích giữ cơ chế Thử lại bằng cùng mã yêu cầu, không tự gửi khi offline.
- Dùng chung nút sao lưu/khôi phục mã ví. Mỗi ví chỉ đọc/ghi nông trại của mình. Các tab tự đồng bộ mỗi 10 giây; thao tác mất phản hồi giữ mã yêu cầu qua tải lại, chỉ gửi lại khi người chơi bấm **Thử lại**. Không tự tạo ví khác khi lỗi mạng.
- Giao diện Việt/Anh; chạm đất/luống/ao/chuồng hoặc dùng WASD/phím mũi tên để đi. Menu mặc định đóng, không còn thanh mục luôn hiện ở dưới. Đến gần mục tiêu rồi bấm **E** để dùng dụng cụ; **Chi tiết / Shift E** mở bảng cho đúng ô đó, đi ra xa hoặc bấm × để đóng. Chạm mục tiêu chỉ đi tới, không tự bật menu khi đến nơi. Điện thoại chơi ngang; bảng thao tác nằm cạnh bản đồ. Chế độ dọc vẫn mở được mã ví. Nông trại cần mạng để thao tác; cây/cá vẫn lớn khi offline.
- Gieo hạt, tưới nước, thả cá, cho ăn và thu hoạch có hiệu ứng pixel tại ô vừa thao tác, chỉ phát sau khi server xác nhận. Camera luôn theo nhân vật, giữ đúng tỉ lệ khi mở/đóng bảng. Tùy chọn giảm chuyển động dùng hình phản hồi tĩnh.
- Nhân vật có bốn hướng nhìn, bước chân theo quãng đường, đường chạm được làm gọn và không dừng ở từng điểm trung gian. Camera chuyển nhẹ; đất đã tưới sẫm màu, cây lớn dần, cá bơi đổi hướng và mặt ao có gợn nước. Bảng chăm sóc giữ nút ổn định trong lúc gửi yêu cầu; bảng câu cá giữ nguyên thanh canh/nút qua các bước và vừa màn hình ngang 568×320 mà không cần cuộn. Đồ họa pixel tự vẽ, không dùng sprite từ trò chơi khác.
- Mỗi yêu cầu chưa xác nhận được giữ thành một bản ghi riêng trong trình duyệt, tránh tab này ghi đè thao tác của tab kia. Tab còn mở hiện **Thử lại** và xử lý tiếp được khi tab gửi ban đầu đã đóng. Định dạng cũ được đọc lại với đúng ID yêu cầu; xác nhận một thao tác không xóa thao tác khác.

API dùng `X-Wallet-Token`: `GET /api/tea/farm`, `POST /api/tea/farm/enter`, `POST /api/tea/farm/actions`. Action có `requestId` duy nhất (UUID), `type` và trường tương ứng: `item`, `slot`, `cycleId`, `quantity`, `quest`. Server bỏ qua số dư/thời gian/owner do client gửi. Các loại gồm `buy`, `plant`, `stock`, `water`, `feed`, `harvest`, `catch`, `sell`, `upgradePlots`, `upgradePond`, `decorate`, `claim`. Tưới/cho ăn/thu hoạch phải gửi `cycleId` của lứa hiện tại để không tác động nhầm lứa mới.

Tiện ích: `waterAll`, `feedAll`, `harvestAll`, `catchAll` nhận `targets: [{slot, cycleId}]` (1–24 ô không trùng); `sellAll` nhận `sale: [{item, quantity}]` (không trùng mặt hàng, tối đa số lượng trong giỏ). Câu cá dùng `castLine`, `hookFish`, `reelFish`, `stopFishing` và `roundId` của lượt hiện tại trừ khi thả cần mới.

Gà/heo: đứng gần chuồng và chọn **Mua & nuôi** (20 vàng/gà, 35 vàng/heo), hoặc dùng giống đã mua ở chợ. Cho ăn miễn phí một lần: gà cho 1 trứng sau 3 phút, bán 8 vàng; giữ gà và cho ăn tiếp để lấy trứng mới. Heo lớn sau 10 phút, đưa vào giỏ rồi bán 65 vàng; chỗ nuôi trở lại trống. Không có bệnh hoặc mất vật nuôi khi offline. API `raiseAnimal`, `feedAnimal`, `collectAnimal` nhận `kind: chicken|pig`, `slot: 0|1`; chăm/thu nhận thêm `cycleId`, mua trực tiếp nhận `purchase: true`. Giá và thời hạn do server quyết định, không dùng ví xu trả phí. Save cũ tự có chuồng trống, giữ cây/cá/vàng đang có. `tests/tea-farm-livestock.test.js` kiểm tra vòng đời, gửi trùng, lỗi ghi, dữ liệu cũ và phạm vi tương tác.

Firestore thêm `tea_farms/{walletId}` và `tea_farm_actions/{sha256(walletId:requestId)}`. Một transaction cập nhật nông trại và biên nhận chống lặp; cùng mã khác nội dung trả `409`. Biên nhận chỉ lưu fingerprint và thời gian, được giữ để chống gửi lại lâu ngày. Không đổi collection ví, thanh toán, không cần bucket hay biến môi trường mới, không cần migration; nông trại khởi tạo khi chủ ví vào lần đầu. Chỉ Firebase Admin ở server truy cập; không mở Firestore Rules trực tiếp cho client. PWA cache v33 chỉ thêm HTML/CSS/JS công khai của map; API vẫn `no-store`. APK hiện tại mở nội dung web nên nhận map mới sau khi cập nhật nội dung, không cần bản APK riêng.

Câu cá: đến gần cầu gỗ, bấm **Tương tác**, thả cần và chờ 2,5–5 giây. Giật trong 4,5 giây khi cá cắn, rồi kéo trúng vùng xanh 2 nhịp (phổ biến/ít gặp), 3 nhịp (hiếm) hoặc 4 nhịp (cực hiếm). Hụt tăng độ căng dây; hụt 3 lần hoặc quá 12 giây của nhịp hiện tại thì cá thoát. Mỗi nhịp có 650ms nghỉ trước lần kéo tiếp. Cần và mồi miễn phí, không trừ xu; cá câu tách biệt với cá đang nuôi.

Có 12 loài: cá rô, rô phi, lóc, mè vinh, trê, rô đồng, sặc, lươn đồng, thát lát, bỗng, he vàng và cá rồng. Tỉ lệ và giá bán vàng nông trại nằm trong `features/tea/fish-catalog.js`; cá hiếm có vùng xanh nhỏ hơn. **Sổ cá** chỉ mở khi bấm, hiển thị hình pixel, độ hiếm, giá bán và số đã câu. `farm.fishBook` ghi các lượt bắt kể từ bản cập nhật này, giữ sau khi bán cá; không suy đoán lịch sử đã bán trước đó.

Client mới gửi `fishingVersion: 2` khi `castLine`, và `reelStep` server trả về khi `reelFish`. Transaction chỉ nhận đúng bước, cùng request ID không kéo hoặc thưởng hai lần; đổi bước bằng cùng ID trả lỗi. Server tự chọn loài, tính thời điểm và tiến độ, chỉ thêm cá/sổ cá khi kéo đủ nhịp. Lượt cũ và tab cũ không gửi phiên bản vẫn dùng luật một nhịp trước đây. Thời hạn vẫn chạy khi mất mạng, tải lại tiếp tục lượt hiện tại. Không cần cấu hình hoặc collection mới; giá cá cũ và nhiệm vụ câu 3 con giữ nguyên. Cache PWA v39 thêm các tài nguyên giao diện công khai của trò câu cá.

Kiểm thử: `node --test tests/tea-farm.test.js tests/tea-fishing.test.js tests/tea-fishing-v2.test.js`; `tests/browser/tea-farm-context.js` và `tests/browser/tea-fishing.js` chạy bằng Playwright trên `node tests/preview.js`, kiểm tra luồng chăm sóc/câu cá, mất phản hồi sau ghi, các viewport 568×320 / 740×360 / 844×390 / 1024×768 và về quán. Preview có `POST /__test/tea/advance` với `{ "ms": 121000 }` để tăng giờ giả (tối đa một ngày mỗi lần); endpoint này **không có trong server production**. Kiểm tra viewport là mô phỏng trình duyệt, chưa thay thế thử trên thiết bị Android/iOS thật.

`tests/tea-farm-outbox.test.js` kiểm tra lưu riêng yêu cầu và chuyển đổi định dạng cũ; `tests/browser/tea-farm-context.js` tái hiện mất phản hồi rồi tải lại và thử lại, kiểm tra chăm sóc cây/cá/gà/heo, bảng mặc định đóng, đi xa đóng bảng và nút E. `tests/browser/tea-farm-pwa.js` kiểm tra khôi phục ví, cache công khai và mở lại khi offline.

`tests/tea-farm-motion.test.js` kiểm tra đường đi tới mọi luống, bờ ao và cầu câu cá, không đi xuyên vật cản hoặc dừng giữa các điểm. `tests/browser/tea-farm-context.js` quan sát vị trí nhân vật thực sự được vẽ, phạm vi mở/đóng bảng và bố cục trên các kích thước màn hình; `tea-fishing.js` kiểm tra nút/thanh kéo không bị thay node hoặc nhảy vị trí sau phản hồi.

`tests/tea-farm-expansion.test.js` kiểm tra kết nối bản đồ lớn, giới hạn nâng cấp, giao dịch hàng loạt nguyên tử, gửi trùng/đồng thời, ô cũ và lỗi lưu. `tests/browser/tea-farm-context.js` chạy trên preview để kiểm tra bán giỏ, đi nhanh giữa các khu và chăm sóc trên màn hình ngang nhỏ. Các script menu trực tiếp trước v33 (`tea-farm.js`, `tea-farm-care.js`, `tea-farm-motion.js`, `tea-farm-expansion.js`) là kịch bản của giao diện cũ; dùng context suite cho giao diện hiện tại.

Quán là sân trà 2D có tranh pixel gốc: sân gạch, cây và hoa, quầy trà mái ngói, bàn gỗ và đủ ghế có lưng tựa. Mặc định tiếng Việt, có nút EN. Khách dùng chung mã ví hiện tại để lưu biệt danh, tóc, quần áo và giày; vào quán miễn phí. Máy tính dùng WASD/phím mũi tên hoặc bấm điểm muốn đến; đường đi tự vòng vật cản. Điện thoại có camera theo nhân vật và cụm phím ảo. Khách tự đi tới ghế trống rồi bấm **Sit/Ngồi**. Tám bàn có sức chứa 2, 4 hoặc 8 người, tổng 34 ghế cho tối đa 32 khách. Bàn đều công cộng; bàn có người cho chọn hỏi trước, bỏ đi hoặc ngồi luôn. Hỏi trước không giữ ghế; server vẫn quyết định ai giành ghế trước bằng transaction. Chủ bàn chuyển cho người ngồi lâu nhất khi chủ rời đi.

Nút di chuyển, cần và nút đánh dùng pointer capture, dừng khi thả ngoài vùng bấm, hủy chạm hoặc rời tab. Chỉ vùng điều khiển/canvas chặn chọn chữ, kéo và menu nhấn giữ của Chrome; chat, mã ví và nội dung chuyển khoản vẫn sao chép được. Kiểm thử giữ/thả: `tests/browser/tea-touch-controls.js`.

Người cùng bàn có thể thách **Đấu trường trà đá**. Hai bên nhận kèo rồi vào sân pixel riêng: chuẩn bị 3 giây, đấu 45 giây, mỗi người 20 máu. Máy tính dùng WASD/phím mũi tên để đi, J/Space đấm, K đá, Shift lướt né; điện thoại có cần di chuyển và ba nút riêng, dùng đồng thời được. Đấm mất 2 máu trong tầm 68px và chờ 450ms; đá mất 3 máu trong tầm 92px và chờ 850ms. Phải áp sát và hướng về đối thủ, đánh xa hoặc quay lưng bị hụt. Lướt kéo dài 180ms, né đòn trong 120ms đầu và hồi sau 1,8 giây. Thanh máu, đồng hồ và nút điều khiển nằm ngoài sân, không che nhân vật.

Server giữ vị trí, va chạm, hướng đánh, máu và kết quả trong bộ nhớ, cập nhật 20 lần/giây qua Socket.IO; không ghi Firestore mỗi bước hoặc nhận vị trí/máu tự khai. Một tab điều khiển nhân vật, số thứ tự input chống thao tác cũ; input tự hết hiệu lực sau 250ms và ngắt kết nối dừng di chuyển ngay. Tải lại khôi phục trận còn hạn và số thứ tự điều khiển. Hết giờ so máu, hết máu thua ngay; rời trận nhận thua nhưng giữ ghế và món. Người đứng dậy hoặc mất kết nối quá 45 giây bỏ trận. Kèo chờ tự hết hạn sau 20 giây. Server khởi động lại hủy trận đang chơi; trận hoàn tất giữ để xem lại trong 60 giây. Trò vui không dùng tiền hoặc xu. Luồng thử hai trình duyệt dùng dữ liệu giả: `node tests/preview.js`, rồi chạy `tests/browser/tea-brawl-controls.js` bằng Playwright.

Người đang ngồi có thể gọi **trà đá 5.000đ** hoặc **đĩa bánh 10.000đ**. Mỗi đơn tạo một QR VietQR riêng với mã `DH`; webhook SePay hiện tại phân biệt đơn quán và lượt nạp xu. Thanh toán thiếu giữ đơn chờ, đủ tiền tạo đúng một món, còn tiền dư hoặc tiền gửi sau khi hủy được cộng vào ví theo quy tắc 1.000đ = 1 xu và giữ phần lẻ. Nhân viên pixel mang món tới bàn hiện tại; nếu khách đứng dậy thì món chờ đến khi khách ngồi lại. Mỗi món có ba lần bấm Uống/Ăn và chỉ chủ món sử dụng được.

**Tiến lên miền Nam** chơi miễn phí cho 2–4 người cùng bàn. Mỗi người nhận 13 lá từ bộ 52 lá, chọn một hoặc nhiều lá rồi bấm **Đánh**, **Bỏ lượt**, **Bỏ chọn** hoặc **Gợi ý**; có **Gom đôi và bộ / Xếp theo số**. Bài người khác được giữ kín; server quyết định tính hợp lệ và kết quả. Không trừ xu hoặc cộng thưởng.

Luật Tiến lên ở quán: 3 < 4 < … < A < 2; bích < chuồn < rô < cơ. Hỗ trợ rác, đôi, bộ ba, tứ quý, sảnh từ ba lá không có 2, ba và bốn đôi thông. Ba đôi thông chặt một heo; tứ quý chặt một/đôi heo hoặc ba đôi thông; bốn đôi thông chặt một/đôi heo, ba đôi thông, tứ quý và bốn đôi thông nhỏ hơn, kể cả ngoài lượt. Bộ cùng loại và cùng độ dài phải lớn hơn bộ trước. Bỏ lượt là bỏ cả vòng; khi mọi người còn lại bỏ, người đánh cuối mở vòng mới. Ván đầu mở bằng lá nhỏ nhất đã chia (3 bích nếu có); ván sau người thắng trước mở. Mỗi lượt 30 giây, hết giờ tự bỏ lượt hoặc đánh lá nhỏ nhất nếu đang mở vòng. Đây là ván nhanh: ai hết bài trước thắng, không áp dụng tới trắng, phạt thối hay cược. Luật tổ hợp/chặt tham khảo [hướng dẫn ZingPlay](https://play.zing.vn/detail-games/chi-tiet.tien-len-mien-nam.2.html); các khác biệt của quán được ghi ngay trong mục Luật chơi.

Lựa chọn lá giữ nguyên khi cập nhật; thao tác gửi ID ván, phiên bản và ID yêu cầu, lỗi mạng gửi lại đúng ID nên không đánh hai lần. Người rời bàn hủy ván, server khởi động lại cũng hủy ván đang chơi, không ảnh hưởng món hay ví. Server giữ nhịp 2 giây giữa thao tác và mỗi lượt vẫn đủ 30 giây sau khoảng chờ; lá đã xác nhận bay từ tay xuống bàn.

Trên màn hình ngang rộng tối đa 1.100px, bàn bài dùng toàn màn hình; khi cầm dọc sẽ hiện nhắc xoay máy.

Quán dùng Socket.IO để đồng bộ chuyển động, ghế, tin nhắn và trạng thái món. Phiên bản này chạy một tiến trình Node; không tăng số replica nếu chưa bổ sung Socket.IO adapter và kho trạng thái dùng chung. Trang quản trị `/tra-da/admin` dùng phiên đăng nhập hiện có để xem đơn, sửa giá cho đơn mới và gửi lại nhân viên khi cần.

## Luật chơi

- Mỗi 1.000đ thực nhận cộng 1 xu. Phần lẻ dưới 1.000đ được giữ trong ví và cộng dồn với lần nạp sau.
- Mỗi ván trừ 1 xu. Thắng nhận tổng 2, 3 hoặc 5 xu theo mức Thường, Khó và Siêu khó.
- Có năm trò: Bắn xu vào bát, Dừng kim, Bắt tim, Nhớ chuỗi và Chạm đúng thứ tự.
- Kết quả và số dư do server xử lý. Trình duyệt chỉ gửi thao tác chơi.
- Đủ 100 xu có thể gửi yêu cầu đổi một ly trà sữa. Người quản trị duyệt, đánh dấu đã tặng hoặc từ chối kèm lý do; từ chối hoàn đúng 100 xu.

Trình duyệt giữ một mã ví ngẫu nhiên trong `localStorage`. Các tab cùng trình duyệt dùng chung ví. Người chơi nên bấm **Sao lưu mã ví** vì xóa dữ liệu trình duyệt khi chưa sao lưu sẽ làm mất quyền truy cập. Mã ví được gửi bằng header `X-Wallet-Token`, không nằm trong URL.

Chỉ các QR được tạo từ phiên bản ví mới mới cộng xu. Các mã cũ không có `walletId` được lưu audit khi webhook đến nhưng không cộng vào ví.

## Locly AI — `/ai`

Trang AI dùng chung ví xu. Khách bấm bắt đầu để trả 10 xu và mở một phiên 60 phút chạy liên tục. Locly AI do người quản trị trực tiếp vận hành và soạn câu trả lời, không gọi API AI. Hệ thống nhận tối đa ba phiên còn hạn cùng lúc; khách thứ tư không bị trừ xu. Nếu hết giờ mà quản trị chưa gửi phản hồi nào, 10 xu được hoàn nguyên tử đúng một lần.

Khách và quản trị gửi được văn bản cùng tối đa ba ảnh JPEG, PNG hoặc WebP, mỗi ảnh tải lên tối đa 5 MB. Server giải mã, xoay, thu nhỏ và nén mỗi ảnh thành WebP dưới 700 KB trước khi lưu trong document Firestore riêng tư. Ảnh chỉ đọc qua API đã xác thực, không có URL công khai. Tin nhắn và ảnh hết quyền truy cập, sau đó được xóa sau 7 ngày kể từ lúc phiên kết thúc.

Trang quản trị AI ở `/ai/admin`, dùng chung `ADMIN_PASSWORD` và phiên đăng nhập hiện có. Âm báo tin mới mặc định tắt. Ảnh trong cuộc trò chuyện có thể bấm để xem lớn ở cả trang khách và trang quản trị.

## Locly Party — `/party`

Locly Party là phòng chơi chung cho 3–10 người. Chủ phòng tạo mã sáu ký tự hoặc sao chép link mời; khách chỉ cần nhập biệt danh, không cần tài khoản và không tốn xu. Bốn trò có sẵn là **Tòa án bạn thân**, **Ai viết câu này?**, **Kẻ nằm vùng** và **Vẽ chuyền tay**. Câu hỏi, vai trò bí mật, phân công, thời hạn và kết quả đều do server quản lý; trình duyệt chỉ gửi lựa chọn, câu trả lời hoặc bài vẽ.

Chủ phòng có thể thêm bot khi thiếu người. Bot luôn sẵn sàng, chiếm một chỗ trong giới hạn 10 người và chơi bằng bộ máy phía server ở cả bốn trò; bot không có token, không thể nhận quyền chủ phòng và có thể bị xóa ở phòng chờ. Một người thật thêm hai bot là đủ bắt đầu trận, không phát sinh phí ngoài lượt chơi hoặc gói Party hiện có.

Trong **Vẽ chuyền tay**, mỗi người mở một chuỗi bằng câu tối đa 120 ký tự. Cả phòng lần lượt vẽ và đoán trên các chuỗi khác nhau; mỗi người chỉ thấy bài ngay trước mình. Canvas dùng hệ tọa độ 800 × 600, hỗ trợ chuột và cảm ứng, tám màu, ba cỡ bút, tẩy, hoàn tác và lưu bản nháp trên thiết bị. Khi trận kết thúc, thành viên được mở toàn bộ chuỗi, xem lớn từng hình và tải chuỗi thành PNG. Ảnh PNG/WebP tải lên tối đa 1 MB, được server giải mã và mã hóa lại thành WebP tối đa 128 KB; bài và ảnh tự hết quyền truy cập sau 7 ngày.

Mỗi ví có một trận miễn phí. Sau đó chủ ví trả **19 xu** để mở phòng trong hai giờ; đồng hồ chỉ bắt đầu khi trận trả phí đầu tiên chạy. Gói đã mua nhưng chưa bắt đầu sẽ tự hoàn 19 xu sau 24 giờ, đúng một lần. Chủ phòng có thể khóa phòng, mời người chơi ra, trao quyền điều khiển và đóng phòng. Âm báo chuyển lượt mặc định tắt; mỗi người tự bật trên thiết bị của mình.

Trang quản trị Party ở `/party/admin`, dùng chung phiên quản trị. Quản trị có thể xem phòng, đóng phòng có lý do và hoàn phí nguyên tử khi cần.

## Cấu hình

Giữ cấu hình Firebase Admin hiện có và đặt các biến sau trên server:

```dotenv
ADMIN_PASSWORD=<mat-khau-quan-tri>
SESSION_SECRET=<chuoi-ngau-nhien-dai>
DONATION_BANK_CODE=MB
DONATION_BANK_ACCOUNT=6999912092003
DONATION_BANK_ACCOUNT_NAME="LY TAN LOC"
SEPAY_WEBHOOK_API_KEY=<khoa-webhook-rieng>
PAYMENT_PAGE_ONLY=true
```

Sinh khóa ngẫu nhiên bằng:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Firebase chỉ cần kết nối được tới Firestore, không cần bật Firebase Storage hay nâng cấp gói để dùng ảnh chat. Có thể dùng ba biến `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, hoặc `FIREBASE_SERVICE_ACCOUNT_BASE64` như mô tả trong `.env.example`. Thiếu Firestore thì không tạo được ví hoặc hồ sơ. Thiếu cấu hình nhận tiền vẫn vào quán và trò chuyện được nhưng nút gọi món và tạo QR bị khóa. Giao dịch tiền không dùng cơ chế JSON dự phòng của blog.

Trang quản trị ở `/xin-tien/admin`, dùng `ADMIN_PASSWORD`. Phiên đăng nhập nằm ở server, cookie `httpOnly`, thao tác thay đổi trạng thái có CSRF token và đăng nhập bị giới hạn số lần thử. Trang này hiển thị thông tin liên hệ cùng lịch sử xu gần đây của ví.

## Thiết lập webhook SePay

1. Kết nối tài khoản MB nhận tiền trên SePay và triển khai ứng dụng bằng HTTPS.
2. Tạo webhook tới `https://<domain>/api/webhooks/sepay`.
3. Chọn giao dịch **Tiền vào** và định dạng **JSON**.
4. Chọn xác thực **API Key**, nhập đúng `SEPAY_WEBHOOK_API_KEY`. SePay sẽ gửi `Authorization: Apikey <key>`.
5. Nếu dùng bộ lọc nội dung, cho phép mã `DH` theo sau bởi 7 chữ số, ví dụ `DH0123456`.
6. Bật tự động gửi lại khi server trả lỗi để SePay thử lại nếu Firestore tạm gián đoạn.

Server kiểm tra khóa bằng phép so sánh an toàn, đúng tài khoản nhận, giao dịch tiền vào, số tiền hợp lệ và mã trong `code` hoặc `content`. Số xu dùng số tiền thực nhận. Cùng một mã có thể nhận nhiều giao dịch có ID khác nhau; cùng ID SePay chỉ được ghi nhận một lần. Webhook chỉ trả `{"success":true}` sau khi transaction Firestore hoàn tất.

Tham khảo [Webhook SePay](https://docs.sepay.vn/tich-hop-webhooks.html) và [SePay Test Mode](https://docs.sepay.vn/test-mode.html).

## Cài Locly Tea trên điện thoại

Trang `/tra-da` là PWA tên **Locly Tea**, mở thẳng vào quán và ưu tiên chơi ngang. Trên Android, bấm **Cài quán → Tải APK Android**. Nếu muốn cài trực tiếp bằng trình duyệt, Chrome có mục **Cài đặt ứng dụng**; khi Chrome bị kẹt, Firefox Android có mục **⋮ → Cài đặt → Thêm vào màn hình chính**. Trên iPhone, mở bằng Safari rồi chọn **Chia sẻ → Thêm vào Màn hình chính → Mở dưới dạng ứng dụng**. Hãy sao lưu mã ví trước khi chuyển cách mở vì dữ liệu có thể không dùng chung giữa các trình duyệt và APK.

Android còn có [APK Locly Tea](https://github.com/jocol1/blogger/releases/latest/download/locly-tea.apk) ký riêng (Android 7.0 trở lên). Trong quán, bấm **Cài quán → Tải APK Android**, mở file vừa tải và xác nhận cài; nếu máy hỏi, cho phép trình duyệt cài ứng dụng này. APK không cần Chrome tạo WebAPK. Sao lưu mã ví trước khi chuyển sang APK. Mã SHA-256 của bản 1.0.0: `ECA255610567BCB602118BD881B5CE88D241C9ABF0453DC0BD1B1D7022E60CA0`. Dự án và hướng dẫn build nằm trong `android/`; khóa ký được giữ ngoài repository.

Manifest yêu cầu `standalone` và `landscape`. Điện thoại đang cầm dọc sẽ tạm khóa thao tác chơi, nhắc xoay ngang nhưng vẫn cho mở sao lưu/khôi phục ví và hướng dẫn cài. Service worker chỉ cache tài nguyên giao diện công khai; API, ví, chat, QR, quản trị và yêu cầu ghi dữ liệu luôn đi qua mạng. Bản cài vẫn cần Internet. Khi có phiên bản mới, người chơi chủ động bấm **Cập nhật khi chơi xong**; ứng dụng không tự tải lại giữa ván hoặc trong lúc còn đơn thanh toán.

Ô ăn quan và Đổ xúc xắc đã được gỡ. API cũ của hai trò trả `410 game_removed`; khi server khởi động, ván cũ còn hoạt động được đóng an toàn mà không xóa lịch sử.

Khu quán không còn danh sách bàn trống; người chơi tự nhìn ghế trong Canvas, dùng joystick hoặc WASD tới ghế rồi dùng nút Ngồi. Đồng hồ trên quán dùng giờ Việt Nam và cập nhật mỗi giây. Ánh sáng đổi mượt lúc bình minh/hoàng hôn, ban đêm phủ tối quán và bật đèn vàng. Xe máy hoặc ô tô pixel xuất hiện theo nhịp có khoảng nghỉ, chạy hai chiều trên phần đường; chế độ giảm chuyển động ẩn xe đang chạy nhưng vẫn giữ đồng hồ và ánh sáng.

## Dữ liệu và API

Menu quán pixel gồm trà đá 5.000đ, đĩa bánh 10.000đ, trà chanh 10.000đ, cà phê sữa đá 15.000đ và hạt hướng dương 10.000đ. Mỗi món có ba lần dùng. Danh mục dùng chung ở `public/tea/menu.js`; giá đã lưu của món cũ được giữ nguyên khi thêm món. Quản trị có thể sửa giá từng món tại `/tra-da/admin`; đơn đã tạo giữ giá lúc đặt.

Ăn/uống chỉ phát hiệu ứng sau khi server trừ phần thành công. Sự kiện có `eventId` để trình duyệt bỏ qua bản gửi trùng qua HTTP và Socket.IO. Nhân vật nâng cốc/đưa tay ăn, có cảnh phóng to cạnh nút để xem trên điện thoại; chế độ giảm chuyển động tắt phần chuyển động và hạt trang trí. Thanh toán và món vẫn là trải nghiệm pixel, không giao đồ ăn thật.

Các collection riêng của tính năng này:

- `game_wallets`, `game_wallet_tokens`
- `game_sessions`
- `game_redemptions`, `game_meta`
- `donation_requests`, `donation_tokens`, `donation_idempotency`, `donation_sepay_events`
- `chat_sessions`, `chat_messages`, `chat_images`, `chat_meta`
- `party_rooms`, `party_tokens`, `party_actions`, `party_purchases`, `party_drawing_contributions`
- `tea_profiles`, `tea_rooms`, `tea_messages`, `tea_orders`, `tea_order_attempts`
- `tea_items`, `tea_consume_attempts`, `tea_settings`
- `tea_tienlen_games`, `tea_tienlen_actions`, `tea_tienlen_starts` (Tiến lên miền Nam và ID thao tác chống trùng)
- `tea_social_games`, `tea_social_actions` (Cờ tướng)
- `tea_lift_scores`, `tea_lift_meta` (bảng ca trực của trò thang máy)

Firebase Admin ở server là bên duy nhất đọc/ghi các collection. Firestore Security Rules không được cấp quyền trực tiếp cho trình duyệt. Token ví và token tra cứu QR chỉ được lưu dưới dạng SHA-256.

Các API chính:

- `POST /api/game/wallets`, `GET /api/game/wallet`
- `GET /api/game/current`
- `POST /api/game/sessions`, `POST /api/game/sessions/:id/action`
- `POST /api/game/redemptions`, `GET /api/game/redemption`
- `POST /api/donations`, `GET /api/donations/status`
- `POST /api/webhooks/sepay`
- `GET/POST /api/chat/sessions`, `GET/POST /api/chat/sessions/:id/messages`
- `GET /api/chat/sessions/:id/images/:messageId/:index`
- `/api/chat/admin/*` cho phiên quản trị
- `POST /api/party/rooms`, `POST /api/party/rooms/:code/join`
- `GET /api/party/rooms/:code`, `POST /api/party/rooms/:code/actions`
- `POST /api/party/rooms/:code/purchase`
- `POST /api/party/rooms/:code/drawings`, `GET /api/party/rooms/:code/drawings/:imageId`
- `/api/tea/profile`, `/api/tea/state`, `/api/tea/seats/*`, `/api/tea/chat`
- `/api/tea/orders`, `/api/tea/order`, `/api/tea/items/consume`
- `POST /api/tea/tienlen`, `GET /api/tea/tienlen/current`, `POST /api/tea/tienlen/action`
- `POST /api/tea/seats/:seatId/ask`, `GET /api/tea/seat-requests`, `POST /api/tea/seat-requests/:id/respond`
- `/api/tea/fights`, `/api/tea/fights/current`, `/api/tea/fights/:id/respond`, `/api/tea/fights/:id/hit`
- `POST /api/tea/games`, `GET /api/tea/games/:key`, `POST /api/tea/games/:key/action` (`xiangqi`; trò đã gỡ, `/api/tea/cards*` và `/api/tea/card-games/*` trả `410 game_removed`)

Lịch sử ví chỉ trả về khi có đúng token ví. API trạng thái đổi quà không trả thông tin liên hệ; thông tin này chỉ hiện trong phiên quản trị.

## Kiểm thử

```powershell
npm test
node tests/preview.js
```

`npm test` dùng Firestore test double. Ngoài hồi quy game và SePay, bộ kiểm thử kiểm tra giới hạn ba phiên chat, chống trừ xu trùng, quyền đọc tin/ảnh, nén WebP, khóa gửi khi hết giờ, hoàn 10 xu đúng một lần, xóa dữ liệu sau 7 ngày, quyền phòng Party, phân công Vẽ chuyền tay, chống gửi trùng và quyền xem ảnh theo lượt.

Preview ở `http://127.0.0.1:3101/tra-da`, `/xin-tien`, `/ai` và `/party` dùng RAM với tài khoản `0000000000`; tuyệt đối không chuyển tiền thật vào QR preview. Mật khẩu quản trị local là `local-admin`. Sau khi tạo QR trên preview, có thể gửi webhook giả:

```powershell
$testPayload = @{
  id = 10001
  accountNumber = '0000000000'
  code = '<ma-DH-tren-preview>'
  content = '<ma-DH-tren-preview>'
  transferType = 'in'
  transferAmount = 100000
} | ConvertTo-Json

Invoke-RestMethod -Method Post `
  -Uri 'http://127.0.0.1:3101/api/webhooks/sepay' `
  -Headers @{ Authorization = 'Apikey local-preview-only' } `
  -ContentType 'application/json' `
  -Body $testPayload
```

Trước khi dùng tiền thật, nên xác minh toàn bộ luồng trên một dự án Firebase thử và SePay Test Mode riêng: tạo ví → nhận webhook → mua giờ chat → gửi ảnh → quản trị trả lời → hết giờ/hoàn xu. Sau đó xác minh tiếp game và đổi quà trước khi dùng dữ liệu thật.
