---
title: "~/.ssh/config وAnsible وProxyJump"
description: "استورد المضيفين من ~/.ssh/config دفعة واحدة، بما في ذلك المفاتيح وProxyJump؛ ويقرأ Davish الملف فقط."
sidebar:
  order: 6
---

استورد المضيفين من `~/.ssh/config` دفعة واحدة، بما في ذلك المفاتيح و`ProxyJump`؛ ويقرأ Davish الملف فقط. الخوادم التي خلف bastion تتصل عبره، ولكل قفزة فحص مفتاح مضيف خاص بها، وتعيد السلسلة كلها الاتصال من تلقاء نفسها.

تستخدم Ansible بالفعل؟ يقرأ تبويب **Ansible inventory** ملف مخزون بصيغة INI (يجد `/etc/ansible/hosts` أو `$ANSIBLE_INVENTORY` أو الملف المذكور في `~/.ansible.cfg`، أو تختار الملف): `ansible_host` و`ansible_user` و`ansible_port` وملف المفتاح و`ProxyJump` في `ansible_ssh_common_args`، مع متغيرات المجموعات والنطاقات مثل `web[01:03]`. اختر المضيفين واحدًا واحدًا أو مجموعة كاملة دفعة واحدة؛ ولا تُحفظ المجموعات. وكلمات المرور في المخزون لا تُقرأ أبدًا، والمضيفون الذين يستخدمون قوالب أو Vault أو اتصالًا غير SSH يُسردون مُتخطَّين مع السبب. ومخزونات YAML لا تُقرأ بعد.

![استيراد الخوادم من مخزون Ansible](../../../../../../.app/assets/screenshots/en/import-ansible.jpg)
