# Toán Học Sống — sách toán sống thời AI

Một cuốn sách điện tử "sống": độc giả đọc như sách thật (lật trang 3D, mục lục, cỡ chữ, nền giấy/đêm),
còn tác giả thêm bài mới, câu hỏi mới, âm thanh, video bất cứ lúc nào.

## Hai đường link đi thành một cặp

| Ai dùng | Link |
|---|---|
| 📖 Độc giả (chạy sách) | **https://hoanganhtuan18092004-code.github.io/livingmath/** |
| ✍️ Tác giả (bàn viết) | **https://hoanganhtuan18092004-code.github.io/livingmath/#tac-gia** |

Kho mã nguồn: https://github.com/hoanganhtuan18092004-code/livingmath

Link riêng cho từng bài: `.../#bai-ham-sin-cos`, `.../#bai-mat-phang-3-diem`, `.../#bai-so-gan-dung-sai-so`, `.../#bai-tam-ti-cu`, `.../#bai-phuong-phap-toa-do`, `.../#bai-cong-thuc-cong`, `.../#bai-tong-thanh-tich`, `.../#bai-ban-chat-ha-bac` · cho từng trang: `.../#trang-5`.

## Cấu trúc thư mục

```
index.html          trang sách (cả độc giả lẫn tác giả)
assets/style.css    giao diện
assets/app.js       dàn trang, lật trang, âm thanh, video, bàn viết
assets/katex/       bộ hiển thị công thức toán (chạy cả khi không có mạng CDN)
data/book.js        NỘI DUNG SÁCH: file duy nhất thay đổi khi cập nhật bài
```

## Đưa lên GitHub (làm một lần)

1. Tạo kho mới trên GitHub, ở đây là `livingmath` (Public).
2. Tải toàn bộ các file trong thư mục này lên kho (Add file → Upload files, kéo cả thư mục `assets`, `data`).
3. Vào **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, thư mục `/ (root)` → Save.
4. Sau 1–2 phút, sách có ở https://hoanganhtuan18092004-code.github.io/livingmath/.

## Tác giả cập nhật bài như thế nào

Mở link `#tac-gia` → **Bàn viết của tác giả**:

- Sửa thông tin sách, thêm/xoá/sắp xếp bài, gắn nhãn "Mới".
- Viết bài bằng cú pháp đơn giản (bấm các nút trên thanh công cụ để chèn), xem trước ngay bên phải.
- Bản nháp tự lưu trong trình duyệt. Nút **Xem trong sách** để xem bản nháp khi lật trang thật.
- Đăng bài, chọn một trong hai cách:
  - **Đăng lên GitHub** (nhanh nhất): nhập tài khoản, tên kho và một *fine-grained personal access token*
    (GitHub → Settings → Developer settings → Fine-grained tokens → chỉ chọn kho này → quyền *Contents: Read and write*).
    Không chia sẻ mã này với ai; chỉ tích "Nhớ mã" trên máy riêng.
  - **Xuất data/book.js**: tải file về rồi upload đè lên `data/book.js` trong kho trên GitHub.

Lưu ý: ai biết link `#tac-gia` cũng mở được bàn viết, nhưng chỉ người có mã truy cập GitHub mới đăng được bài.

## Cú pháp viết bài

| Viết | Kết quả |
|---|---|
| `## Tiêu đề` | tiêu đề mục |
| `**đậm**`, `*nghiêng*` | chữ đậm, nghiêng |
| `$\sin\alpha$` / `$$\sin^2\alpha+\cos^2\alpha=1$$` | công thức trong dòng / riêng dòng (LaTeX) |
| `> ghi chú` | khung ghi chú |
| `- ý` | gạch đầu dòng |
| `[ghi nhớ] ...` | khung "Ghi nhớ" |
| `[hỏi] Câu hỏi? \|\| Đáp án` | câu hỏi có nút "Xem đáp án" |
| `[audio] https://voca.ro/... \| chú thích` | trình phát âm thanh (Vocaroo, file .mp3, Google Drive) |
| `[video] https://youtu.be/... \| chú thích` | video YouTube (bấm để phát ngay trong trang) |
| `[hình] link-ảnh \| chú thích` | hình minh hoạ |
| `[link] url \| chữ` | liên kết |
| `[tương tác] duong-tron` | đường tròn đơn vị quay được, vẽ đồ thị sin |
| `[tương tác] tam-giac` | hình tam giác vuông đối, kề, huyền |
| `[tương tác] mat-phang \| 1,0,0; 0,2,0; 0,0,3` | mặt phẳng qua 3 điểm A, B, C trong Oxyz: học sinh nhập toạ độ, kéo để xoay, máy tính vectơ pháp tuyến và phương trình |
| `[tương tác] sai-so \| 1234567; 300` | nhập số gần đúng a và độ chính xác d: vẽ đoạn chứa số đúng, tính sai số tương đối, làm tròn đúng quy tắc |
| `[tương tác] ti-cu \| 1; 1; 1; 0` | tứ diện ABCD 3D, kéo các hệ số α, β, γ, δ để thấy tâm tỉ cự I di chuyển (kể cả hệ số âm, tổng bằng 0) |
| `[tương tác] hinh-hop \| 1; 1; 1` | hình hộp ABCD.A'B'C'D' đặt vào Oxyz: kéo a, b, c, xem toạ độ đỉnh, mặt phẳng (A'BD), khoảng cách từ A, AC' có vuông góc không |
| `[tương tác] cong-thuc-cong \| 45; 30` | kéo hai góc a, b trên đường tròn đơn vị, máy tính hai vế công thức cộng và so sánh sin(a + b) với sin a + sin b |
| `[tương tác] tong-tich \| 70; 20` | cộng hai vectơ đơn vị thành hình thoi: thấy cos a + cos b, sin a + sin b là bóng của vectơ tổng; kiểm chứng công thức tổng thành tích và sin a + cos a = √2 sin(a + 45°) |
| `[tương tác] ha-bac \| 30` | góc nội tiếp x và góc ở tâm 2x trên đường tròn (AF = 1 + cos 2x = 2cos²x), kèm đồ thị cos²x, sin²x dao động quanh trung bình ½ |
| `---` | sang trang mới |

Sách tự dàn trang theo kích cỡ màn hình: máy tính hiện hai trang mở, điện thoại hiện một trang.

## Lịch sử phiên bản

- **v1.7.0** (11/12/2026): thêm Bài 8 "Bản chất của các công thức hạ bậc" (ba góc nhìn: đồ thị, góc nội tiếp, giá trị trung bình; điện xoay chiều và giá trị hiệu dụng; 3 ví dụ; hạ bậc ba và chuỗi Fourier; 5 câu hỏi); thêm hình tương tác `[tương tác] ha-bac`; sửa lỗi chữ đậm chứa công thức hiện nguyên dấu `**`.
- **v1.6.0** (11/12/2026): thêm Bài 7 "Biến đổi tổng thành tích và tích thành tổng" (chứng minh từ công thức cộng, câu vè, ý nghĩa hình học hình thoi, sin a + cos b, a sin x + b cos x, giá trị lớn nhất, phương trình, tiếng phách khi lên dây đàn, 5 câu hỏi); thêm hình tương tác `[tương tác] tong-tich`.
- **v1.5.0** (11/12/2026): thêm Bài 6 "Các công thức cộng lượng giác" (sai lầm hay gặp, bốn công thức và câu vè, chứng minh bằng tích vô hướng, 3 ví dụ, công thức nhân đôi, phép quay, 5 câu hỏi); thêm hình tương tác `[tương tác] cong-thuc-cong`.
- **v1.4.0** (05/12/2026): thêm Bài 5 "Phương pháp toạ độ trong không gian" (hệ trục Oxyz, bảng công thức, đường thẳng, mặt phẳng, mặt cầu, khoảng cách và góc, đặt hệ trục cho bài hình không gian, 3 ví dụ, 5 câu hỏi); thêm hình 3D `[tương tác] hinh-hop`; sửa thanh trượt tràn ngang trên điện thoại.
- **v1.3.0** (04/12/2026): thêm Bài 4 "Tâm tỉ cự trong không gian" (định nghĩa, các trường hợp riêng, công thức toạ độ, bài toán cực trị, 3 ví dụ, 5 câu hỏi luyện tập); thêm hình 3D `[tương tác] ti-cu`.
- **v1.2.0** (03/12/2026): thêm Bài 3 "Số gần đúng và sai số" (số đúng, số gần đúng, sai số tuyệt đối, độ chính xác, sai số tương đối, quy tròn, 5 câu hỏi luyện tập); thêm công cụ `[tương tác] sai-so`; dàn trang chính xác hơn (chờ font công thức, giữ chỗ cho ô kết quả).
- **v1.1.0** (03/12/2026): thêm Bài 2 "Phương trình mặt phẳng đi qua 3 điểm không thẳng hàng" (tích có hướng, quy trình 4 bước, 2 ví dụ, phương trình đoạn chắn, 5 câu hỏi luyện tập); thêm hình tương tác 3D `[tương tác] mat-phang`; sửa link thẳng tới bài (`#bai-...`) khi mở lần đầu.
- **v1.0.0** (03/12/2026): bản đầu tiên, Bài 1 "Hàm sin và hàm cos: bóng của một chuyển động quay".
