---
title: Connect from your phone
description: Install Davish on an iPhone or Android phone, bring your servers over with a QR code, then make a key on the phone or send one from the computer.
sidebar:
  order: 2.5
---

Davish on the phone is the same app as on the desktop, laid out for a small screen. It keeps its own keys: no password or private key leaves your computer when you move your servers over. This page goes from installing the app to logging in with a key made on the phone.

## 1. Install the app

**Android 8 or later:** download `Davish-…-android.apk` from the [latest release](https://github.com/2hjaito/davish/releases/latest) on the phone and open it.

**iPhone with iOS 16 or later:** the release has `Davish-…-ios-unsigned.ipa`, which you sign with an Apple ID before it can run:

1. On a Mac or PC, install [Sideloadly](https://sideloadly.io/). Tools that only copy apps over, such as 3uTools, can't install it: iOS refuses an app that is not signed.
2. Plug in the iPhone, drop the IPA into Sideloadly, type an Apple ID and press **Start**. A second Apple ID made for this is a good idea; it has nothing to do with the one your iPhone is signed in with, so it can't lock the phone.
3. On the iPhone, open **Settings → General → VPN & Device Management**, tap your Apple ID under Developer App and trust it. If iOS asks for **Developer Mode**, turn it on in **Settings → Privacy & Security** and let the phone restart.

With a free Apple ID the signature lasts 7 days. Then the app won't open until you press Start in Sideloadly again with the same IPA; your servers and keys stay.

## 2. Bring your servers over

1. On the computer, open **All servers** and choose **Send to phone**. A QR code appears with the servers listed and the jump servers they need.
2. On the phone, tap **Scan from computer** on the welcome screen (or in All servers later) and point the camera at the code.

![All servers → Send to phone on the computer: a QR code with the servers, no password or key](../../../../assets/docs/desk-servers-qr-en.jpg)

![On the phone: Scan from computer on the welcome screen, the camera on the code, then the servers on the home screen](../../../../assets/docs/phone-servers-en.jpg)

The code carries names, addresses and users only: no password, passphrase, key or key path. So the phone can't log in yet; the next steps give it a key of its own.

## 3. Log in once with the password

Open the server on the phone. If it logs in with a password, type it when asked. If it logs in with a key on the computer, edit it on the phone (touch and hold it in All servers, **Edit**) and pick **Password** for now. You need this one login to put the phone's key on the server; skip to [No password on the server?](#no-password-on-the-server) if there isn't one.

## 4. Make a key on the phone

1. Open **Keys** and go to the **On this phone** tab (swipe the row of tabs if it is out of sight).
2. Tap **+**, then **Create a key on this phone**. Keep **Ed25519**, give it a name, and a passphrase if you like.

![On the phone: SSH keys → On this phone, + → Create a key on this phone, then the new key](../../../../assets/docs/phone-key-make-en.jpg)

The private key stays in the app's storage on the phone; its passphrase, if any, goes to the phone's keychain.

## 5. Put the key on the server and use it

1. Tap the new key, then **Copy to server**. Davish shows the command that adds the key's public line to `~/.ssh/authorized_keys` and runs it once you confirm.
2. Tap **Use to log in to this server**. From now on the phone logs in with its key, and the password is no longer needed for it.

![Copy to server shows the command before it runs; then Use to log in to this server](../../../../assets/docs/phone-key-server-en.jpg)

To take the phone's access away later, remove that line in **Keys → Server logins**, from the phone or the computer.

## Send a key from the computer (no copying files)

Already have a key on the computer that the server knows? Send it to the phone with a QR code. Nothing leaves the computer until you confirm, and only the phone in your hand can open it.

1. On the computer, open **SSH keys → On this computer**, pick the key and choose **Send to phone**. A code appears for three minutes. It holds no key.
2. On the phone, open **SSH keys → On this phone**, tap the camera (**Receive from computer**) and scan the code. The phone shows six digits.
3. The computer names the phone that asked. Type the six digits shown on the phone and press **Send the key**.
4. The key appears on the phone. Tap it, then **Use to log in to this server**.

![The QR code for sending a key, on the computer](../../../../assets/docs/keyx-1-qr-en.jpg)

![On the phone: the camera on the computer’s code, then the six digits to type on the computer](../../../../assets/docs/phone-keyx-en.jpg)

![Typing the phone's six digits on the computer](../../../../assets/docs/keyx-2-confirm-en.jpg)

![The key is on its way to the phone](../../../../assets/docs/keyx-3-sent-en.jpg)

How it stays with the right phone:

- You type the phone's digits; there is no one-tap approve. Three wrong tries end the transfer.
- If a second device scans the same code, the computer stops and sends nothing, and says the code may have been seen.
- The key is sealed for that phone alone before it leaves. It passes through davish.app, which cannot read it and forgets it within three minutes.
- A key with a passphrase keeps it: the phone asks for it when the key is used.

A key made on the phone (step 4 above) is still the safest choice: its private half never leaves the phone.

## No password on the server?

If the server only accepts keys, add the phone's key from the computer:

1. On the phone, make the key (step 4), tap it and choose **Copy public key**. Send the line to yourself any way you like (notes, chat): a public key is not a secret.
2. On the computer, connected to that server, open **Keys → Server logins**, tap **+** and paste the line.
3. Back on the phone, tap the key and **Use to log in to this server**.

## Use a key you already have

You can import an existing private key instead of making one. Move the file to the phone so it never passes through a chat or mail service (AirDrop into Files on an iPhone, a USB cable on Android), then in **Keys → On this phone** tap the import button and pick it. Delete the copy in Files afterwards. A key made on the phone is the safer choice: the private key never leaves it.
