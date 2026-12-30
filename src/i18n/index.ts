import { en, type Dict } from './en'
import { vi } from './vi'
import { zh } from './zh'
import { ko } from './ko'
import { fr } from './fr'
import { ar } from './ar'
import { ru } from './ru'
import { ja } from './ja'

export type Locale = 'en' | 'vi' | 'zh' | 'ko' | 'fr' | 'ar' | 'ru' | 'ja'

export const dicts: Record<Locale, Dict> = { en, vi, zh, ko, fr, ar, ru, ja }

/** Each locale's path and the name it goes by in its own language. */
export const locales: { id: Locale; path: string; name: string; hreflang: string }[] = [
  { id: 'en', path: '/', name: 'English', hreflang: 'en' },
  { id: 'vi', path: '/vi/', name: 'Tiếng Việt', hreflang: 'vi' },
  { id: 'zh', path: '/zh/', name: '简体中文', hreflang: 'zh-CN' },
  { id: 'ko', path: '/ko/', name: '한국어', hreflang: 'ko' },
  { id: 'fr', path: '/fr/', name: 'Français', hreflang: 'fr' },
  { id: 'ar', path: '/ar/', name: 'العربية', hreflang: 'ar' },
  { id: 'ru', path: '/ru/', name: 'Русский', hreflang: 'ru' },
  { id: 'ja', path: '/ja/', name: '日本語', hreflang: 'ja' },
]
