(() => {
  const directory = document.querySelector('.course-directory');
  const links = Array.from(directory.querySelectorAll('a'));
  const headings = links.map(link => document.getElementById(link.hash.slice(1)));

  function markChapter() {
    if (!directory.getClientRects().length) return;
    const top = parseFloat(getComputedStyle(directory).top) + 2;
    let current = 0;
    headings.forEach((heading, index) => {
      if (heading.getBoundingClientRect().top <= top) current = index;
    });
    links.forEach((link, index) => {
      if (index === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', markChapter, { passive: true });
  window.addEventListener('resize', markChapter);
  window.addEventListener('pageshow', markChapter);
  markChapter();

  const tabs = Array.from(document.querySelectorAll('.archive-tab'));
  function selectTab(selected) {
    for (const tab of tabs) {
      const active = selected === tab;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const targets = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
      const next = tabs[targets[event.key]];
      if (!next) return;
      event.preventDefault();
      selectTab(next);
      next.focus();
    });
  });
})();
