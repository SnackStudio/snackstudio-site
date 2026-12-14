const mobileMenu = document.querySelector('.site-header .mobile-menu');

document.addEventListener('pointerdown', event => {
  if (mobileMenu.open && !mobileMenu.contains(event.target)) mobileMenu.open = false;
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && mobileMenu.open) {
    mobileMenu.open = false;
    mobileMenu.querySelector('summary').focus();
  }
});

matchMedia('(max-width:820px), (horizontal-viewport-segments:2)').addEventListener('change', () => { mobileMenu.open = false; });
