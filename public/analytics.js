// Google Analytics 4. Runs only on the production host, so local and preview traffic stays out of reports.
(() => {
  if (location.hostname !== 'snackstud.io' ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  const id = 'G-Y2P7YZBBBZ';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
  const script = document.createElement('script');
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  script.async = true;
  document.head.append(script);
})();
