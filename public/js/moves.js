// Client-side type/class filtering on the current Move Dex page.
(function () {
  'use strict';

  const root = document.getElementById('moves-root');
  if (!root) {
    return;
  }

  const tbody = document.getElementById('moves-tbody');
  const classBtns = [...document.querySelectorAll('.mv-class-btn')];
  const typeSelect = document.getElementById('moves-type-filter');
  let activeClass = '';

  function applyFilter() {
    const type = typeSelect.value;
    tbody.querySelectorAll('tr').forEach((tr) => {
      const okCls = !activeClass || tr.dataset.cls === activeClass;
      const okType = !type || tr.dataset.type === type;
      tr.hidden = !(okCls && okType);
    });
  }

  classBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeClass = btn.dataset.cls;
      classBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyFilter();
    });
  });

  typeSelect.addEventListener('change', applyFilter);
})();
