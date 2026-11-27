/* Búsqueda del hero: filtra el catálogo real de profesionales. */
(function () {
  var form = document.getElementById('hero-search');
  var input = document.getElementById('hero-query');
  var count = document.getElementById('hero-count');
  if (!form || !input) return;

  function runSearch(term) {
    var target = document.getElementById('worker-search');
    if (target) {
      target.value = term;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    var section = document.getElementById('professionals');
    if (section) section.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    runSearch(input.value.trim());
  });

  document.querySelectorAll('[data-hero-query]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var term = chip.getAttribute('data-hero-query') || '';
      input.value = term;
      runSearch(term);
    });
  });

  /* Dato real: cuántos profesionales hay registrados (se oculta si no hay ninguno). */
  window.addEventListener('hode:workersLoaded', function (event) {
    var total = event.detail && event.detail.count;
    if (!count) return;
    if (total > 0) {
      count.textContent = total === 1 ? '1 profesional registrado' : total + ' profesionales registrados';
      count.hidden = false;
    } else {
      count.hidden = true;
    }
  });
})();
