---
title: Kết nối từ điện thoại
description: Cài Davish trên iPhone hoặc Android, chuyển server sang bằng mã QR, rồi tạo khóa trên điện thoại hoặc gửi khóa từ máy tính sang.
sidebar:
  order: 2.5
---

Davish trên điện thoại là cùng app với bản desktop, sắp xếp lại cho màn hình nhỏ. Điện thoại giữ khóa riêng của nó: khi chuyển server sang, không mật khẩu hay khóa riêng nào rời máy tính. Trang này đi từ lúc cài app tới lúc đăng nhập bằng khóa tạo ngay trên điện thoại.

## 1. Cài app

**Android 8 trở lên:** tải `Davish-…-android.apk` từ [bản phát hành mới nhất](https://github.com/2hjaito/davish/releases/latest) ngay trên điện thoại rồi mở.

**iPhone iOS 16 trở lên:** bản phát hành có `Davish-…-ios-unsigned.ipa`, phải ký bằng một Apple ID thì mới chạy được:

1. Trên máy Mac hoặc PC, cài [Sideloadly](https://sideloadly.io/). Các công cụ chỉ chép app sang như 3uTools không cài được, vì iOS từ chối app chưa ký.
2. Cắm iPhone, kéo file IPA vào Sideloadly, nhập Apple ID rồi bấm **Start**. Nên dùng một Apple ID phụ tạo riêng cho việc này; nó không liên quan tới Apple ID đang đăng nhập trên iPhone nên không thể khóa máy.
3. Trên iPhone, vào **Cài đặt → Cài đặt chung → Quản lý VPN & thiết bị**, chọn Apple ID của bạn trong mục Ứng dụng nhà phát triển và bấm tin cậy. Nếu iOS đòi **Chế độ nhà phát triển**, bật trong **Cài đặt → Quyền riêng tư & Bảo mật** rồi để máy khởi động lại.

Với Apple ID miễn phí, chữ ký có hạn 7 ngày. Hết hạn thì app không mở được cho tới khi bạn bấm Start trong Sideloadly lần nữa với cùng file IPA; server và khóa vẫn còn nguyên.

## 2. Chuyển server sang

1. Trên máy tính, mở **Tất cả server** và chọn **Gửi sang điện thoại**. Một mã QR hiện ra, chứa các server đang liệt kê và các máy nhảy chúng cần.
2. Trên điện thoại, bấm **Quét từ máy tính** ở màn hình chào (hoặc trong Tất cả server về sau) rồi đưa camera vào mã.

![Tất cả server → Gửi sang điện thoại trên máy tính: mã QR chứa các server, không có mật khẩu hay khóa](../../../../../assets/docs/desk-servers-qr-vi.jpg)

![Trên điện thoại: Quét từ máy tính ở màn hình chào, đưa camera vào mã, rồi các server hiện ở màn hình chính](../../../../../assets/docs/phone-servers-vi.jpg)

Mã chỉ chứa tên, địa chỉ và user: không có mật khẩu, passphrase, khóa hay đường dẫn file khóa. Vì vậy điện thoại chưa đăng nhập được; các bước sau cho nó một khóa riêng.

## 3. Đăng nhập một lần bằng mật khẩu

Mở server trên điện thoại. Nếu server đăng nhập bằng mật khẩu, nhập khi được hỏi. Nếu trên máy tính nó đăng nhập bằng khóa, sửa server trên điện thoại (chạm và giữ nó trong Tất cả server, chọn **Sửa**) và tạm chọn **Mật khẩu**. Bạn cần một lần đăng nhập này để đưa khóa của điện thoại lên server; nếu server không cho đăng nhập bằng mật khẩu, xem [Server không có mật khẩu?](#server-không-có-mật-khẩu).

## 4. Tạo khóa trên điện thoại

1. Mở **Khóa SSH** và chuyển sang tab **Trên máy này** (vuốt hàng tab nếu không thấy).
2. Bấm **+**, chọn **Tạo key trên máy này**. Giữ **Ed25519**, đặt tên, thêm passphrase nếu muốn.

![Trên điện thoại: Khóa SSH → Trên máy này, + → Tạo key trên máy này, rồi khóa vừa tạo](../../../../../assets/docs/phone-key-make-vi.jpg)

Khóa riêng nằm trong bộ nhớ của app trên điện thoại; passphrase (nếu có) nằm trong keychain của điện thoại.

## 5. Đưa khóa lên server và dùng nó

1. Bấm vào khóa vừa tạo, rồi **Đưa lên server**. Davish hiện lệnh thêm dòng public key vào `~/.ssh/authorized_keys` và chạy khi bạn xác nhận.
2. Bấm **Dùng để đăng nhập server này**. Từ giờ điện thoại đăng nhập bằng khóa của nó, không cần mật khẩu nữa.

![Đưa lên server hiện lệnh trước khi chạy; sau đó Dùng để đăng nhập server này](../../../../../assets/docs/phone-key-server-vi.jpg)

Muốn thu hồi quyền vào của điện thoại về sau, xóa dòng đó trong **Khóa SSH → Đăng nhập server**, từ điện thoại hay máy tính đều được.

## Gửi khóa từ máy tính sang (không phải chép file)

Đã có sẵn một khóa trên máy tính mà server nhận? Gửi nó sang điện thoại bằng mã QR. Chưa xác nhận thì chưa có gì rời máy tính, và chỉ chiếc điện thoại trên tay bạn mở được khóa.

1. Trên máy tính, mở **Khóa SSH → Trên máy này**, chọn khóa rồi chọn **Gửi sang điện thoại**. Một mã hiện ra trong 3 phút, mã không chứa khóa.
2. Trên điện thoại, mở **Khóa SSH → Trên máy này**, chạm nút máy ảnh (**Nhận từ máy tính**) rồi quét mã. Điện thoại hiện 6 số.
3. Máy tính hiện tên điện thoại đang xin nhận. Gõ 6 số đang hiện trên điện thoại rồi bấm **Gửi khóa**.
4. Khóa hiện trên điện thoại. Chạm vào nó, rồi **Dùng để đăng nhập server này**.

![Mã QR gửi khóa trên máy tính](../../../../../assets/docs/keyx-1-qr-vi.jpg)

![Trên điện thoại: camera đưa vào mã trên máy tính, rồi 6 số để gõ trên máy tính](../../../../../assets/docs/phone-keyx-vi.jpg)

![Gõ 6 số của điện thoại trên máy tính](../../../../../assets/docs/keyx-2-confirm-vi.jpg)

![Khóa đang được gửi tới điện thoại](../../../../../assets/docs/keyx-3-sent-vi.jpg)

Vì sao không gửi nhầm thiết bị:

- Bạn phải gõ 6 số của điện thoại, không có nút duyệt một chạm. Sai 3 lần thì dừng.
- Nếu có thiết bị thứ hai quét cùng mã, máy tính dừng lại, không gửi gì và báo mã có thể đã bị nhìn thấy.
- Khóa được mã hóa riêng cho đúng điện thoại đó trước khi rời máy. Nó đi qua davish.app, nơi không đọc được và xóa nó trong vòng 3 phút.
- Khóa có passphrase thì vẫn giữ passphrase: điện thoại hỏi khi dùng khóa.

Khóa tạo ngay trên điện thoại (bước 4 ở trên) vẫn là cách an toàn nhất: khóa riêng không bao giờ rời máy.

## Server không có mật khẩu?

Nếu server chỉ nhận khóa, thêm khóa của điện thoại từ máy tính:

1. Trên điện thoại, tạo khóa (bước 4), bấm vào nó và chọn **Copy public key**. Gửi dòng đó cho chính mình bằng cách nào cũng được (Ghi chú, chat): public key không phải bí mật.
2. Trên máy tính, đang kết nối server đó, mở **Khóa SSH → Đăng nhập server**, bấm **+** và dán dòng vừa chép.
3. Quay lại điện thoại, bấm vào khóa và chọn **Dùng để đăng nhập server này**.

## Dùng khóa đã có

Bạn có thể nhập một khóa riêng đã có thay vì tạo mới. Chuyển file sang điện thoại sao cho nó không đi qua dịch vụ chat hay email nào (AirDrop vào app Tệp trên iPhone, cáp USB trên Android), rồi trong **Khóa SSH → Trên máy này** bấm nút nhập và chọn file. Xong thì xóa bản sao trong app Tệp. Khóa tạo ngay trên điện thoại vẫn an toàn hơn: khóa riêng không bao giờ rời máy.
