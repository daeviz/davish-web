---
title: "Notify"
description: "Get a message on Telegram, Zalo Bot, Discord, WeCom, ntfy or a webhook when a cron job fails or a deploy ends. A small script on the server, nothing running in the background."
sidebar:
  order: 3.5
---

Notify sends messages from your server to **Telegram**, **Zalo Bot**, **Discord**, **WeCom** (WeChat Work), **ntfy** or any **webhook**: when a cron job fails, when a deploy ends, or from your own scripts. Davish installs one small script on the server, `~/.local/bin/davish-notify`, that needs only `sh` and `curl`. Nothing runs in the background and no Davish service sits in between: the server talks to the chat app directly.

This page sets up a Telegram channel, then uses it from cron, a deploy and other servers. The other channels work the same way; each shows how to get its token when you pick it. Notify is in Davish 1.21.0 and later.

## 1. Add a channel

1. Open **Notify** from Launchpad (`⌘K`, type *notify*).
2. Press **+** (or **Add channel**) and pick **Telegram**.
3. Get a token and a chat ID, as the dialog says:
   - In Telegram, message **@BotFather**, send `/newbot` and follow it. It replies with the bot's token.
   - Send your new bot a message (or add it to a group and write there), then open `https://api.telegram.org/bot<token>/getUpdates` in a browser: the number after `"chat":{"id":` is the chat ID. A group's starts with `-100`.
4. Give the channel a name (it goes in the commands, so short and lowercase: `alerts`, `ops`), paste the token and the chat ID, and press **Save**.

![Add channel: Telegram picked, how to get the token, the name, bot token and chat ID](../../../../assets/docs/notify-add-en.jpg)

The first channel installs the script. Each channel is one file in `~/.config/davish-notify/channels/` that only your user can read. Davish keeps no copy of the token: the card shows only its ends, and editing a channel asks for it again.

## 2. Send a test

Press **Send test** on the channel. A message arrives in the chat within a second or two, and Davish says whether Telegram took it. If not, the error tells why: a wrong token, a chat the bot is not in, or a server that cannot reach the service.

## 3. Use it

Open **Use it** on a channel for lines ready to copy. **>_** types a line into a Terminal tab of the server, without pressing Enter, so you can try it; the copy button puts it on the clipboard.

![Use it: a line for a script, one for a cron job that fails, and one that sends a command's output](../../../../assets/docs/notify-use-en.jpg)

```sh
davish-notify -c alerts "Backup done"                              # a message
make deploy || davish-notify -c alerts "Deploy failed on $(hostname)"  # only when it fails
tail -20 /var/log/syslog | davish-notify -c alerts -               # a command's output
davish-notify -c all "…"                                           # every channel
```

A message too long for the service is cut to its limit. Cron and scripts that do not log in may not have `~/.local/bin` on their `PATH`; write the full path there, `~/.local/bin/davish-notify`, as the cron line does.

## 4. Get a message when a cron job fails

In **Cron**, add a job (or edit one) and pick the channel under **Report a failure through**.

![Add a cron job: the command, and ops · Telegram under Report a failure through](../../../../assets/docs/notify-cron-en.jpg)

**Continue** shows the whole crontab line before anything is written. Davish wraps the command so the message goes only when it exits with an error, and keeps a copy of your crontab first:

![The confirmation with the full crontab line: ( command ) || davish-notify … "cron failed on $(hostname): backup.sh"](../../../../assets/docs/notify-cronok-en.jpg)

Editing the job later shows the command and the channel apart again. Root's crontab does not offer a channel, since the script and the channels belong to your user.

## 5. Get a message when a deploy ends

In **Deploy an app**, the **Domain** step has **Tell when it ends, through**. Pick the channel: the deploy sends one message when it is done (*Deployed shop-api on web-1*), or when a step fails and it stops (*Deploy of shop-api stopped on web-1*). A message that cannot be sent never counts as a failed deploy.

![Deploy an app, Domain step: Tell when it ends, through ops · Telegram](../../../../assets/docs/notify-dep-en.jpg)

## 6. Use the same channels on other servers

**Use on other servers…** at the foot of the app (or **Other servers…** on one channel) sets up the script on the servers you tick and copies the channels you tick there, in one step. The copies are readable by the login user only. If a server already has a channel of that name, Davish asks before it replaces it.

![Use on other servers: the channels and the servers to set up, a server that is not connected greyed out](../../../../assets/docs/notify-share-en.jpg)

## Remove it

**Remove** on a channel deletes its file. **Remove from this server…** lists every file it will delete first, and deletes only the ones Davish wrote; folders go only when nothing else is left in them. Cron lines and scripts that call `davish-notify` are not changed: remove those lines yourself, or they fail quietly.

## Other channels

| Channel | What to paste |
|---|---|
| **Zalo Bot** | In Zalo, open **Zalo Bot Manager**, choose **Create bot**: the token arrives as a message. Message your bot once, then read the chat ID from `getUpdates` as for Telegram. |
| **Discord** | Channel settings → **Integrations** → **Webhooks** → **New webhook** → **Copy webhook URL**. |
| **WeCom** | In a WeCom group chat: **⋯** → **Message Pusher** (group bot) → **Add**, then copy the webhook URL. Personal WeChat has no bot API. |
| **ntfy** | The topic URL, such as `https://ntfy.sh/your-topic`; a token only for a protected topic. |
| **Webhook** | Any URL that takes a JSON `POST` with `text`, `host` and `time`. A Slack incoming webhook works as is. |
