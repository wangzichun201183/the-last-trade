/* Each language has a real HTML entry point and shares the same simulation. */
(() => {
  'use strict';
  const language = document.documentElement.lang.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  window.TradeI18n = Object.freeze({language});
  document.querySelectorAll('.language-switch a').forEach(link => {
    if (link.hreflang === (language === 'zh' ? 'zh-CN' : 'en')) link.setAttribute('aria-current', 'page');
  });
})();
