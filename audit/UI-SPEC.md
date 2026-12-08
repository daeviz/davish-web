# UI-SPEC — scoped /hone:audit (account + public profile)

- SHA: 4f0e1d4 (dirty: branch fix/account-forms, PR #20) · 2026-12-08
- Target: `npm run dev` (localhost:4399), API mocked in Playwright (no real services)
- Driver: Playwright + local Chrome, DPR 2, reduced motion · axe-core 4.x
- Scope: account tabs (overview, profile, profile with forms open, devices, security, data) + public profile × 1440×900 and 390×844. Not covered: sign-in/register/reset, dark theme, error states (WAIVED: need a failing API; see F-07).

## Verdict

**POLISH.** The layout and hierarchy hold up; what still reads as scaffolding is in the details: subtle text under the contrast floor, three equal-weight buttons in the header, device rows with no spacing, masked-only password fields, and generic error copy.

## Top 5 by impact

1. F-01 `--fg-subtle` fails 4.5:1 site-wide (3.63:1 light, 4.32:1 dark).
2. F-02 Password fields have no show/hide toggle (7 fields).
3. F-03 Device rows have no vertical padding: the title touches the divider above it.
4. F-04 Header: three equal-weight outline buttons; "Sửa" duplicates the Hồ sơ tab.
5. F-05 Nav: accessible names don't contain the visible text (language button, GitHub stars).

## Findings

### F-01 · P2 · contrast (axe `color-contrast`) — visual-foundations
- Evidence: `audit/axe/*.json` on every screen: `.who-since`, `.sub-form small`, `footer > p`, `a[data-report]`. Measured `#7a8193` on `#f6f7f9` = 3.63:1; dark `#6f7687` on `#0a0b10` = 4.32:1.
- Code: `src/styles/global.css:11`, `:56`, `:77` (`--fg-subtle`).
- Fix: light `--fg-subtle: #656b7c` (4.96:1 on bg, 5.32:1 on panel); dark `#7d8496` (5.25:1 on bg, 4.74:1 on `--raise`).
- Accept: axe `color-contrast` reports no node using `--fg-subtle` on any audited screen.

### F-02 · P0 (forms playbook) · password fields masked-only — forms
- Evidence: `account-security--default--1440.png` (change-password form), DOM: 7 `input[type=password]` with no reveal control.
- Code: `src/components/AccountPage.astro:132,140,201,600,805,811,865`.
- Fix: one script-driven reveal button per password field (eye / eye-off icon, `aria-pressed`, `aria-label` "Show password"), inside the field's right edge; 36×36 hit area.
- Accept: every `input[type=password]` has a sibling `button[aria-pressed]` that toggles its `type` to `text` and back.

### F-03 · P2 · device rows unspaced — visual-foundations
- Evidence: `account-devices--default--1440.png`: "Mac mini" sits on the divider (0px gap), while profile rows have 12px.
- Cause: rows are built by `src/scripts/account.ts:867` (`li.className = 'item-wrap'`); `.item-wrap` at `src/components/AccountPage.astro:1414` is a scoped selector, so script-made `li`s never match.
- Fix: `.items :global(.item-wrap)` for the padding rule.
- Accept: device `li` computed `padding-top` = 12px.

### F-04 · P2 · equal-weight header actions — rubric §5 "one obvious primary CTA"
- Evidence: every account shot: "Xem hồ sơ công khai", "Sửa", "Đăng xuất" share one style; "Sửa" is a link to `#profile`, the same as the Hồ sơ tab two rows below.
- Code: `src/components/AccountPage.astro` `.who-actions`.
- Fix: drop "Sửa" (the title already links to `#profile`); keep "Xem hồ sơ công khai" and "Đăng xuất".
- Accept: `.who-actions` has 2 controls.

### F-05 · P1 · accessible name ≠ visible text (axe `label-content-name-mismatch`)
- Evidence: `audit/axe/*.json`: `button[aria-haspopup]` (shows "Tiếng Việt", named "Language"), `a[aria-label="GitHub"]` (shows "725").
- Code: `src/components/Nav.astro:51`, `:74`.
- Fix: language button: drop `aria-label`, add visually-hidden prefix text; GitHub link: `aria-label` "GitHub, 725 stars" built from the count.
- Accept: axe `label-content-name-mismatch` clean.

### F-06 · P1 · "Đăng xuất" means two things — rubric §1 "identical labels mean the same thing"
- Evidence: `account-devices--default--1440.png`: per-device "Đăng xuất" (revokes that device) next to the header "Đăng xuất" (ends this web session).
- Fix: per-device label "Gỡ thiết bị" / "Remove device" in all 6 locales.
- Accept: no two controls on one screen share a label with different effects.
- Not fixed in this pass (copy change in 6 locales): backlog.

### F-07 · P1 · generic error copy — forms anti-pattern
- Evidence: `src/i18n/vi.ts:216` `failed: 'Có lỗi xảy ra. Thử lại nhé.'` used by `explain()` for every unmapped error.
- Fix: per-action failure copy that names the action ("Không lưu được họ tên. Thử lại nhé."); network-off already has its own text.
- Not fixed in this pass: backlog.

### F-08 · P2 · overview tab has no heading
- Evidence: `account-overview--default--1440.png`: every other tab opens with an h2 (Hồ sơ, Thiết bị của bạn, …); overview opens straight on a card.
- Backlog (judge's taste).

## Fix pass (same branch)

- Fixed: F-01 (plus the same check on `.chip.ok` and the danger red, found once axe listed every node: new tokens `--ok-text` #11702f and `--danger` #c62a2f in light), F-02, F-03, F-04, F-05; removed devices no longer fade their text with opacity.
- Re-run: axe reports **0 violations** on all 7 screens (`audit/axe/*.json`); shots re-captured.
- Second pass: F-06 (per-device button "Sign out device" / "Đăng xuất máy này" in 6 locales, `aria-label` names the device), F-07 (fallback error names the account server and the next step, 6 locales), F-08 (overview opens with its h2). On a phone, a row whose button is long wraps the button under the text.
- Re-run after the second pass: axe 0 violations on all 7 screens; error state shot with a mocked 500.

## Coverage

14 cells captured (7 screens × 2 viewports, viewport + full-page each) in `audit/shots/`; axe for the 7 screens at 1440 in `audit/axe/`. Waived: dark theme, error/loading states (mock API answers 200 only).
