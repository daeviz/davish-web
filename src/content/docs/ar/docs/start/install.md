---
title: التثبيت
description: ثبّت Davish على macOS أو Windows أو Linux.
sidebar:
  order: 1
---

التطبيقات الجاهزة لأنظمة macOS (نسخة شاملة) وWindows وLinux مرفقة مع كل [إصدار](https://github.com/2hjaito/davish/releases)، أو استخدم الأزرار في [الصفحة الرئيسية](/ar/#download). Davish مجاني ومفتوح المصدر (GPL-3.0).

## مديرو الحزم

```sh
brew install --cask daeviz/davish/davish      # macOS
scoop bucket add davish https://github.com/daeviz/scoop-davish
scoop install davish                          # Windows
sudo apt install ./Davish-…-linux-amd64.deb   # Debian, Ubuntu: download the .deb first
```

يرفض Homebrew 7 حزمة cask من مستودع (tap) خارجي إن كنت قد أضفت المستودع فقط. الأمر ذو السطر الواحد أعلاه يثق به أثناء التثبيت؛ وإن كنت قد نفّذت `brew tap daeviz/davish` قبلًا، فنفّذ أيضًا `brew trust daeviz/davish`. يتبع المستودع وسلة scoop كل إصدار. كما يزيل Homebrew حظر macOS للتطبيق غير الموقَّع. ملف `.deb` يملكه apt، فثبّت الإصدار التالي بالطريقة نفسها.

## macOS

macOS 12 أو أحدث، بمعالج Apple silicon أو Intel. افتح `Davish-…-macos-universal.pkg` للتثبيت في مجلد التطبيقات.

Davish غير موقَّع رقميًا بعد، لذا يحظره macOS في أول مرة:

1. انقر **Done**.
2. افتح **إعدادات النظام ← الخصوصية والأمان**.
3. انقر **Open Anyway** بجانب السطر الخاص بـ Davish (وكرّر ذلك لـ `Davish.app` إن حُظر).

أو نفّذ `xattr -dr com.apple.quarantine` على الملف الذي نزّلته.

## Windows

Windows 10 أو أحدث، 64 بت. شغّل `Davish-…-windows-amd64-setup.exe`، أو `Davish-…-windows-arm64-setup.exe` على حاسوب ARM (Snapdragon)؛ يثبّت Davish لك وحدك في `%LOCALAPPDATA%\Programs\Davish` دون صلاحيات المسؤول، فيستطيع تحديث نفسه، ويثبّت بيئة WebView2 إن كانت ناقصة. قد ينبّه SmartScreen إلى ناشر غير معروف: اختر **مزيد من المعلومات ← تشغيل على أي حال**.

ملف `.zip` نسخة محمولة: فُكّ ضغطه وشغّل `Davish.exe`، ولا شيء يُثبَّت.

## Linux

x86-64 مع GTK 3 وWebKitGTK 4.1 (على Debian وUbuntu: `libgtk-3-0` و`libwebkit2gtk-4.1-0`). فُكّ ضغط `Davish-…-linux-amd64.tar.gz` وشغّل `Davish`.

يحوي الأرشيف أيضًا `davish.png` و`install-desktop.sh`. شغّل `./install-desktop.sh` مرة واحدة لإضافة Davish إلى قائمة تطبيقاتك مع أيقونته. هذا مهم على Wayland (KDE وGNOME)، حيث تأتي أيقونة النافذة من ملف سطح مكتب وليس من البرنامج نفسه: بدونه لا تظهر أيقونة في النافذة ولا في شريط المهام. شغّل Davish من القائمة بعد ذلك. يكتب السكربت ملفًا واحدًا هو `~/.local/share/applications/Davish.desktop`، ويوجّهه إلى المجلد الذي شُغّل منه (شغّله مرة أخرى إن نقلتَ المجلد)، ويزيله الأمر `./install-desktop.sh --remove`. ولا يحتاج إلى root.

## Android وiPhone (نسخة تجريبية)

**Android 8 أو أحدث.** نزّل `Davish-…-android.apk` من [أحدث إصدار](https://github.com/2hjaito/davish/releases/latest) على الهاتف وافتحه؛ يطلب Android مرة واحدة السماح بالتثبيت من المتصفح أو مدير الملفات. التطبيق غير متوفر على Google Play. كل APK موقّع بمفتاح المشروع، ولا يُثبَّت الجديد فوق القديم إلا إذا تطابق التوقيع. للتحقق من الملف، يعرض الأمر `apksigner verify --print-certs` بصمة SHA-256 للشهادة لمقارنتها بالسطر في ملاحظات الإصدار.

**iPhone بنظام iOS 16 أو أحدث.** يتضمن كل إصدار الملف `Davish-…-ios-unsigned.ipa`. لا تسمح Apple بتثبيت تطبيق غير موقّع، فوقّعه بمعرّف Apple الخاص بك في أداة تحميل جانبي مثل Sideloadly أو AltStore (مع معرّف Apple مجاني يبقى التوقيع 7 أيام، ويمكن للأداة تجديده)، أو ابنه من المصدر في Xcode.

تنتقل خوادمك من سطح المكتب عبر **كل الخوادم ← إرسال إلى الهاتف**، وهو رمز QR لا يحمل كلمة مرور ولا مفتاحًا. على الهاتف، سجّل الدخول بمفتاح تنشئه هناك أو تستورده من ملف تختاره، أو بكلمة المرور.

## التحديثات

يتحقق Davish من الإصدارات الجديدة من تلقاء نفسه. وحين يصدر إصدار يعرض ما تغيّر مع **Update** و**Later** و**Skip this version**؛ ثم ينزّل التحديث ويتحقق من توقيعه ويعيد التشغيل إليه. راجع [التحديثات](/ar/docs/the-desktop/updates/).
