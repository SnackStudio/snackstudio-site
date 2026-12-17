// Static Vercel Web Analytics integration. Local and preview traffic stays out of production reports.
(() => {
  if (location.origin !== 'https://snackstud.io' ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  if (!canonical || new URL(canonical).origin !== location.origin) return;

  window.va = window.va || function () {
    (window.vaq = window.vaq || []).push(arguments);
  };
  window.va('beforeSend', event => ({...event, url:canonical}));
  const script = document.createElement('script');
  script.src = '/_vercel/insights/script.js';
  script.async = true;
  document.head.append(script);
})();
