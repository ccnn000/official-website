(() => {
  const index = document.querySelector('.award-index');
  const exhibits = document.querySelectorAll('.exhibit-display figure');

  function showSelection() {
    const selected = index.querySelector('input:checked');
    for (const exhibit of exhibits) {
      exhibit.hidden = exhibit.id !== selected.getAttribute('aria-controls');
    }
  }

  index.addEventListener('change', showSelection);
  window.addEventListener('pageshow', showSelection);
})();
