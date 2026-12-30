// davish.app (ADR 0025): the landing page in src/pages, the docs
// under /docs with Starlight. Static HTML; it never ships with the app.
import starlight from '@astrojs/starlight'
import { defineConfig } from 'astro/config'
import { existsSync, realpathSync } from 'node:fs'
import { satteri } from '@astrojs/markdown-satteri'
import { blogSafe } from './src/lib/blog-safe.mjs'

const group = (en, vi, zh, ko, fr, ar, ru, ja, dir) => ({
  label: en,
  translations: { vi, 'zh-CN': zh, ko, fr, ar, ru, ja },
  items: [{ autogenerate: { directory: `docs/${dir}` } }],
})

export default defineConfig({
  site: 'https://davish.app',
  // Posts that moved: this one is now part of the phone post.
  redirects: {
    '/blog/ssh-key-by-qr': '/blog/davish-on-your-phone/',
    '/vi/blog/ssh-key-by-qr': '/vi/blog/davish-on-your-phone/',
  },
  // .app/ may be a link to a working copy of the app (scripts/app.mjs);
  // the dev server reads its screenshots there.
  vite: { server: { fs: { allow: ['.', ...(existsSync('.app') ? [realpathSync('.app')] : [])] } } },
  // Blog posts are Markdown only: no raw HTML, no javascript: links.
  markdown: { processor: satteri({ mdastPlugins: [blogSafe] }) },
  integrations: [
    starlight({
      title: { en: 'Davish Docs', vi: 'Tài liệu Davish', 'zh-CN': 'Davish 文档', ko: 'Davish 문서', fr: 'Documentation Davish', ar: 'توثيق Davish', ru: 'Документация Davish', ja: 'Davish ドキュメント' },
      favicon: '/favicon.svg',
      // The site has its own 404 (src/pages/404.astro): a terminal, and the
      // way from davish.app/u/<name> to a public profile.
      disable404Route: true,
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        vi: { label: 'Tiếng Việt', lang: 'vi' },
        zh: { label: '简体中文', lang: 'zh-CN' },
        ko: { label: '한국어', lang: 'ko' },
        fr: { label: 'Français', lang: 'fr' },
        ar: { label: 'العربية', lang: 'ar', dir: 'rtl' },
        ru: { label: 'Русский', lang: 'ru' },
        ja: { label: '日本語', lang: 'ja' },
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/2hjaito/davish' },
        { icon: 'discord', label: 'Discord', href: 'https://discord.com/invite/eG5txdWaqr' },
      ],
      editLink: { baseUrl: 'https://github.com/daeviz/davish-web/edit/main/' },
      customCss: ['./src/styles/docs.css'],
      // The header's parts, matched to the landing page's nav.
      components: {
        SiteTitle: './src/components/docs/SiteTitle.astro',
        SocialIcons: './src/components/docs/SocialIcons.astro',
        ThemeSelect: './src/components/docs/ThemeSelect.astro',
        LanguageSelect: './src/components/docs/LanguageSelect.astro',
        Footer: './src/components/docs/Footer.astro',
      },
      sidebar: [
        group('Get started', 'Bắt đầu', '入门', '시작하기', 'Prise en main', 'ابدأ', 'Начало работы', 'はじめに', 'start'),
        group('On the server', 'Trên server', '服务器上', '서버에서', 'Sur le serveur', 'على الخادم', 'На сервере', 'サーバー上で', 'on-the-server'),
        group('Services and apps', 'Dịch vụ và ứng dụng', '服务与应用', '서비스와 앱', 'Services et apps', 'الخدمات والتطبيقات', 'Службы и приложения', 'サービスとアプリ', 'services-and-apps'),
        group('Network and security', 'Mạng và bảo mật', '网络与安全', '네트워크와 보안', 'Réseau et sécurité', 'الشبكة والأمان', 'Сеть и безопасность', 'ネットワークとセキュリティ', 'network-and-security'),
        group('The desktop', 'Desktop', '桌面', '데스크톱', 'Le bureau', 'سطح المكتب', 'Рабочий стол', 'デスクトップ', 'the-desktop'),
      ],
    }),
  ],
})
