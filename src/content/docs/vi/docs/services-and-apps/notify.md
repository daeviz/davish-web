---
title: "Bot thông báo (Notify)"
description: "Nhận tin trên Telegram, Zalo Bot, Discord, WeCom, ntfy hay webhook khi cron job lỗi hoặc deploy xong. Một script nhỏ trên server, không có gì chạy nền."
sidebar:
  order: 3.5
---

Notify gửi tin từ server tới **Telegram**, **Zalo Bot**, **Discord**, **WeCom** (WeChat công việc), **ntfy** hay một **webhook** bất kỳ: khi cron job lỗi, khi deploy xong, hoặc từ script của bạn. Davish cài một script nhỏ lên server, `~/.local/bin/davish-notify`, chỉ cần `sh` và `curl`. Không có gì chạy nền và không có dịch vụ nào của Davish đứng giữa: server nói chuyện thẳng với app chat.

Trang này tạo một kênh Telegram, rồi dùng nó cho cron, deploy và các server khác. Các kênh khác làm giống vậy; chọn kênh nào thì hộp thoại chỉ cách lấy token của kênh đó. Notify có từ Davish 1.21.0.

## 1. Thêm kênh

1. Mở **Bot thông báo** từ Launchpad (`⌘K`, gõ *notify*).
2. Bấm **+** (hoặc **Thêm kênh**) và chọn **Telegram**.
3. Lấy token và chat ID như hộp thoại hướng dẫn:
   - Trong Telegram, nhắn cho **@BotFather**, gửi `/newbot` rồi làm theo. Nó trả lời bằng token của bot.
   - Nhắn cho bot vừa tạo một tin (hoặc thêm bot vào nhóm rồi nhắn trong nhóm), sau đó mở `https://api.telegram.org/bot<token>/getUpdates` trên trình duyệt: số sau `"chat":{"id":` là chat ID. Chat ID của nhóm bắt đầu bằng `-100`.
4. Đặt tên kênh (tên nằm trong lệnh, nên ngắn và viết thường: `alerts`, `ops`), dán token và chat ID, bấm **Lưu**.

![Thêm kênh: chọn Telegram, cách lấy token, tên, token bot và chat ID](../../../../../assets/docs/notify-add-vi.jpg)

Kênh đầu tiên sẽ cài script. Mỗi kênh là một file trong `~/.config/davish-notify/channels/` chỉ user của bạn đọc được. Davish không giữ bản sao token: thẻ kênh chỉ hiện hai đầu, và sửa kênh thì phải dán lại.

## 2. Gửi thử

Bấm **Gửi thử** trên kênh. Một hai giây sau tin nhắn tới, và Davish báo Telegram có nhận không. Nếu không, lỗi nói rõ lý do: token sai, bot chưa ở trong chat đó, hay server không gọi ra được dịch vụ.

## 3. Cách dùng

Mở **Cách dùng** trên một kênh để có sẵn các dòng lệnh. Nút **>_** gõ dòng đó vào một tab Terminal của server, không bấm Enter, để bạn thử; nút chép đưa nó vào clipboard.

![Cách dùng: một dòng cho script, một dòng cho cron khi lỗi, một dòng gửi kết quả của lệnh](../../../../../assets/docs/notify-use-vi.jpg)

```sh
davish-notify -c alerts "Backup xong"                              # một tin nhắn
make deploy || davish-notify -c alerts "Deploy lỗi trên $(hostname)"   # chỉ khi lỗi
tail -20 /var/log/syslog | davish-notify -c alerts -               # gửi kết quả của lệnh
davish-notify -c all "…"                                           # gửi mọi kênh
```

Tin quá dài so với giới hạn của dịch vụ sẽ được cắt bớt. Cron và script không đăng nhập có thể không có `~/.local/bin` trong `PATH`; ở đó hãy ghi đường dẫn đầy đủ `~/.local/bin/davish-notify`, như dòng cron mẫu.

## 4. Nhận tin khi cron job lỗi

Trong **Cron**, thêm (hoặc sửa) một tác vụ và chọn kênh ở ô **Báo khi lỗi qua**.

![Thêm tác vụ cron: lệnh, và ops · Telegram ở ô Báo khi lỗi qua](../../../../../assets/docs/notify-cron-vi.jpg)

**Tiếp tục** hiện đầy đủ dòng crontab trước khi ghi. Davish bọc lệnh lại để tin chỉ được gửi khi lệnh thoát với lỗi, và lưu bản sao crontab cũ trước:

![Hộp xác nhận với dòng crontab đầy đủ: ( lệnh ) || davish-notify … "cron failed on $(hostname): backup.sh"](../../../../../assets/docs/notify-cronok-vi.jpg)

Mở sửa lại tác vụ vẫn thấy lệnh gốc và kênh tách riêng. Crontab của root không có ô chọn kênh, vì script và các kênh thuộc về user của bạn.

## 5. Nhận tin khi deploy xong

Trong **Triển khai app**, bước **Tên miền** có ô **Báo khi xong qua**. Chọn kênh: deploy gửi một tin khi xong (*Deployed shop-api on web-1*), hoặc khi một bước lỗi và dừng lại (*Deploy of shop-api stopped on web-1*). Gửi tin không được thì deploy vẫn không bị tính là lỗi.

![Triển khai app, bước Tên miền: Báo khi xong qua ops · Telegram](../../../../../assets/docs/notify-dep-vi.jpg)

## 6. Dùng cùng kênh trên server khác

**Dùng trên server khác…** ở cuối app (hoặc **Server khác…** trên từng kênh) cài script lên những server bạn tick và chép các kênh bạn tick sang đó, trong một bước. Bản chép chỉ user đăng nhập đọc được. Server nào đã có kênh trùng tên thì Davish hỏi trước khi thay.

![Dùng trên server khác: chọn kênh và server, server chưa kết nối bị làm mờ](../../../../../assets/docs/notify-share-vi.jpg)

## Gỡ bỏ

**Xóa** trên một kênh xóa file của kênh đó. **Gỡ khỏi server này…** liệt kê trước mọi file sẽ xóa, và chỉ xóa những file Davish đã ghi; thư mục chỉ bị xóa khi bên trong không còn gì khác. Các dòng cron và script gọi `davish-notify` không bị sửa: bạn tự gỡ những dòng đó, nếu không chúng sẽ lỗi mà không ai biết.

## Các kênh khác

| Kênh | Cần dán gì |
|---|---|
| **Zalo Bot** | Trong Zalo, mở **Zalo Bot Manager**, chọn **Tạo bot**: token gửi về dưới dạng tin nhắn. Nhắn cho bot một lần, rồi đọc chat ID từ `getUpdates` như Telegram. |
| **Discord** | Cài đặt kênh → **Tích hợp** → **Webhook** → **Webhook mới** → **Sao chép URL webhook**. |
| **WeCom** | Trong một nhóm chat WeCom: **⋯** → **Message Pusher** (bot nhóm) → **Thêm**, rồi chép URL webhook. WeChat cá nhân không có API bot. |
| **ntfy** | URL của topic, như `https://ntfy.sh/topic-cua-ban`; chỉ cần token khi topic được bảo vệ. |
| **Webhook** | URL bất kỳ nhận `POST` JSON gồm `text`, `host` và `time`. Webhook gửi vào (incoming webhook) của Slack dùng được ngay. |
