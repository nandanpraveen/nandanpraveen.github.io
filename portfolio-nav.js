(() => {
  const nav = document.getElementById('nav');
  const button = document.getElementById('hamburger');
  const drawer = document.getElementById('nav-drawer');

  function setOpen(open) {
    button.classList.toggle('open', open);
    drawer.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
    drawer.inert = !open;
  }

  function updateTopBar() {
    nav.classList.toggle('scrolled', window.scrollY > 60);
  }

  setOpen(false);
  updateTopBar();
  window.addEventListener('scroll', updateTopBar, { passive: true });
  button.addEventListener('click', () => setOpen(drawer.inert));
  drawer.addEventListener('click', event => {
    if (event.target.closest('a')) {
      setOpen(false);
      button.focus();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !drawer.inert) {
      setOpen(false);
      button.focus();
    }
  });
  window.matchMedia('(max-width: 768px)').addEventListener('change', () => setOpen(false));
})();
