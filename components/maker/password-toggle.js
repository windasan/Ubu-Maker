document.addEventListener('click', e => {
  const b = e.target.closest('[data-show-password]');
  if (!b) return;
  const input = b.previousElementSibling;
  input.type = input.type === 'password' ? 'text' : 'password';
  b.textContent = input.type === 'password' ? 'Lihat password' : 'Sembunyikan password';
});
const attachPasswordToggles = () => {
  document.querySelectorAll('input[type=password]').forEach(i => {
    if (i.dataset.toggleReady) return;
    i.dataset.toggleReady = '1';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'secondary';
    b.dataset.showPassword = '1';
    b.textContent = 'Lihat password';
    i.after(b);
  });
};
new MutationObserver(attachPasswordToggles).observe(document.documentElement, {
  childList: true,
  subtree: true,
});
attachPasswordToggles();
