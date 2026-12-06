import type { StarlightSidebarTopicsUserConfig } from 'starlight-sidebar-topics';

export const museTelegramBridgeTopic: StarlightSidebarTopicsUserConfig[number] = {
  id: 'muse-telegram-bridge',
  label: {
    en: 'Muse Telegram Bridge',
    fa: 'پل تلگرام Muse',
  },
  link: '/projects/muse-telegram-bridge/',
  items: [
    {
      label: 'Overview & Architecture',
      translations: {
        fa: 'معرفی و معماری',
      },
      link: '/projects/muse-telegram-bridge/',
    },
    {
      label: 'Installation & Deployment',
      translations: {
        fa: 'نصب و راه‌اندازی',
      },
      link: '/projects/muse-telegram-bridge/setup/',
    },
    {
      label: 'Rich Messages, Media & Tools',
      translations: {
        fa: 'پیام‌های غنی، رسانه و ابزارها',
      },
      link: '/projects/muse-telegram-bridge/messaging-media/',
    },
    {
      label: 'Commands & Configuration',
      translations: {
        fa: 'دستورها و تنظیمات اجرایی',
      },
      link: '/projects/muse-telegram-bridge/commands-config/',
    },
    {
      label: 'Security & Operations',
      translations: {
        fa: 'امنیت، نگهداری و عیب‌یابی',
      },
      link: '/projects/muse-telegram-bridge/security-operations/',
    },
  ],
};
