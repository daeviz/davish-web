---
title: "تسجيل الدخول الذي لا يعمل إلا عبر OpenSSH"
description: "لوكيل يصدر شهادة عند الطلب (authentik): شغّل ssh master بنفسك ودع Davish يتصل به عبر مقبس التحكم الخاص به."
sidebar:
  order: 7
---

بعض عمليات تسجيل الدخول لا يستطيع Davish إجراءها بنفسه. فالوكيل الذي يصدر شهادة قصيرة الأمد عند الطلب، مثل وكيل authentik، لا يسرد أي مفاتيح حتى يرسل العميل `session-bind@openssh.com`، وعميل SSH الخاص بـ Davish لا يستطيع إرساله. أما OpenSSH فيستطيع. ولهذه الخوادم يتصل Davish باتصال أنشأه OpenSSH بالفعل: OpenSSH يُجري تسجيل الدخول، ولا يرى Davish بيانات اعتمادك أبدًا.

يعمل هذا على Linux وmacOS فقط.

## الإعداد

1. شغّل ssh master للخادم، من طرفية:

   ```sh
   ssh -M -S ~/.ssh/davish-myserver.sock -fN user@host.example.com
   ```

   إن لم يكن الوكيل هو الافتراضي لديك، أضف `-o IdentityAgent=/path/to/agent.sock`. وافق على ما يطلبه الوكيل. يفحص `ssh` مفتاح المضيف بالطريقة المعتادة، عبر `~/.ssh/known_hosts`.
2. في Davish، أضف الخادم أو عدّله. افتح **Advanced: use an ssh control socket** وأدخل مسار المقبس من الخطوة 1: مسارًا مطلقًا، أو مسارًا يبدأ بـ `~/`.
3. احفظ واتصل. تعمل الطرفية والملفات وبقية التطبيقات كما على أي خادم.

يحلّ هذا الحقل محل مصادقة ذلك الخادم، ولا يمكن الجمع بينه وبين خادم قفز. ويكتفي Davish بالاتصال: لا يبدأ master ولا يوقفه. وإن زال master قال Davish ذلك، وتشغّله أنت من جديد.

اجعل المسار قصيرًا. فمسار مقبس Unix محدود بنحو 104 بايت على macOS و108 على Linux، ويفشل `ssh` بالرسالة "ControlPath too long" إن تجاوزت ذلك.

## إبقاء master يعمل (Linux)

ينتهي master عند إعادة التشغيل أو تسجيل الخروج أو انقطاع الشبكة. ويمكن لخدمة `systemd --user` أن تشغّله عند تسجيل الدخول وتعيد تشغيله. احفظ هذا في `~/.config/systemd/user/davish-master-myserver.service`، وغيّر المضيف، وأضف `-o IdentityAgent=...` إن احتجت إليه:

```ini
[Unit]
Description=ssh master for Davish (myserver)

[Service]
ExecStartPre=-/usr/bin/rm -f %t/davish-myserver.sock
ExecStart=/usr/bin/ssh -M -S %t/davish-myserver.sock -N \
  -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes \
  user@host.example.com
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
```

ثم:

```sh
systemctl --user daemon-reload
systemctl --user enable --now davish-master-myserver.service
ssh -S "$XDG_RUNTIME_DIR/davish-myserver.sock" -O check user@host.example.com
```

يجب أن يطبع الأمر الأخير `Master running`. وفي Davish استخدم المسار `$XDG_RUNTIME_DIR/davish-myserver.sock` مكتوبًا كاملًا (يُظهره `echo $XDG_RUNTIME_DIR`، وهو شيء مثل `/run/user/1000`). وهذا المجلد خاص بك وحدك.

ثلاث تفاصيل مهمة:

- يزيل `ExecStartPre` مقبسًا قديمًا. فإن قُتل master بقي مقبسه خلفه، ثم يطبع `ssh -M` "ControlSocket ... already exists, disabling multiplexing" ويُجري اتصالًا عاديًا بلا master، فلا يستطيع Davish الاتصال به.
- ليس للخدمة طرفية، فلا يستطيع `ssh` أن يسأل هل يثق بمضيف جديد. شغّل `ssh user@host.example.com` يدويًا مرة واحدة أولًا، ليكون مفتاح المضيف في `~/.ssh/known_hosts`، وتأكد أن الوكيل يستطيع الإجابة دون أن تكون أمام طرفية (وفي authentik يكون ذلك مطالبة سطح المكتب الخاصة به).
- إن طلب الوكيل موافقتك عبر مطالبة على سطح المكتب (وهذا ما يفعله authentik عبر polkit)، فلا يستطيع عرضها إلا وأنت مسجّل الدخول إلى جلسة رسومية. عند الإقلاع، قبل أن تسجّل الدخول، يُرفض الطلب ("user denied")، وتظل الوحدة ذات `WantedBy=default.target` و`Restart=always` تفشل حتى تفعل. اربط الوحدة بالجلسة الرسومية بدلًا من ذلك: أضف في `[Unit]` السطرين `After=graphical-session.target` و`PartOf=graphical-session.target`، واستخدم في `[Install]` السطر `WantedBy=graphical-session.target`. وسيظل الوكيل يطلب الموافقة من جديد في كل مرة يعاد فيها تشغيل master بعد انقطاع الشبكة. وهذا من اختبار مع authentik أجراه @PlayerFann14.
- **قد تُرفض وحدة `systemd --user` حتى مع ربطها بالجلسة الرسومية.** مع وكيل authentik (الإصدار v0.73.0) فشلت الوحدة فورًا بـ `Permission denied (publickey)`، وسجّل الوكيل `failed to get host token: failed to resolve authorization UID`، بينما عمل أمر `ssh -M` نفسه من طرفية في جلسة سطح المكتب. ويبدو أن الوكيل يريد أن ينحدر المستدعي من الجلسة الرسومية نفسها، وهو ما لا تفعله خدمة `systemd --user`. فإن فشلت وحدتك هكذا، فشغّل master من إدخال بدء تلقائي لسطح المكتب بدلًا من ذلك (القسم التالي).

### إن رُفضت وحدة systemd: شغّله من جلسة سطح المكتب

يعمل إدخال البدء التلقائي داخل جلستك الرسومية، فيستطيع الوكيل عرض مطالبته. احفظ سكربت حلقة صغيرًا في `~/.local/bin/davish-master-myserver.sh` واجعله قابلًا للتنفيذ (`chmod +x`):

```sh
#!/bin/sh
sock="$XDG_RUNTIME_DIR/davish-myserver.sock"
while true; do
  rm -f "$sock"
  ssh -M -S "$sock" -N \
    -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes \
    user@host.example.com
  sleep 30
done
```

ثم `~/.config/autostart/davish-master-myserver.desktop`:

```ini
[Desktop Entry]
Type=Application
Name=ssh master for Davish (myserver)
Exec=sh -c 'exec "$HOME/.local/bin/davish-master-myserver.sh"'
```

يبدأ master بعد تسجيل دخولك، بمطالبة واحدة من الوكيل لكل مضيف، ويبدأ من جديد بعد الانقطاع. استخدم سكربتًا واحدًا وإدخالًا واحدًا لكل مضيف. وهذا الحل البديل من @PlayerFann14.

وعلى macOS شغّل أمر `ssh` نفسه من أي شيء تستخدمه لبدء الأشياء عند تسجيل الدخول.

## الأمان

كل من يستطيع فتح المقبس يحصل على صدفة (shell) باسمك دون تسجيل دخول. ويرفض Davish مقبسًا يملكه مستخدم آخر أو يستطيع الآخرون الوصول إليه (ينشئه `ssh` بالصلاحيات الصحيحة، أو نفّذ عليه `chmod 600`). والمجلد الذي لا يدخله غيرك، مثل `$XDG_RUNTIME_DIR`، مكان جيد له.
