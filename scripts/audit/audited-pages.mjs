export const AUDITED_PAGES = [
  { rel: 'index.html', is404: false, types: ['WebSite'] },
  { rel: 'fa/index.html', is404: false, types: ['WebSite'] },
  { rel: 'about/index.html', is404: false, types: ['Person'] },
  { rel: '404.html', is404: true, types: [] },
  { rel: 'fa/404/index.html', is404: true, types: [] },
  {
    rel: 'projects/chat-automation/index.html',
    is404: false,
    types: ['BreadcrumbList', 'SoftwareSourceCode'],
  },
  {
    rel: 'projects/telegram-uploader-bot/setup/index.html',
    is404: false,
    types: ['BreadcrumbList', 'TechArticle'],
  },
  {
    rel: 'fa/projects/telegram-uploader-bot-cloudflare/architecture/index.html',
    is404: false,
    types: ['BreadcrumbList', 'TechArticle'],
  },
  {
    rel: 'projects/telegram-widget-bot/index.html',
    is404: false,
    types: ['BreadcrumbList', 'SoftwareSourceCode'],
  },
  {
    rel: 'fa/projects/telegram-widget-bot/widget-engine/index.html',
    is404: false,
    types: ['BreadcrumbList', 'TechArticle'],
  },
  {
    rel: 'projects/muse-telegram-bridge/index.html',
    is404: false,
    types: ['BreadcrumbList', 'SoftwareSourceCode'],
  },
  {
    rel: 'fa/projects/muse-telegram-bridge/messaging-media/index.html',
    is404: false,
    types: ['BreadcrumbList', 'TechArticle'],
  },
];
