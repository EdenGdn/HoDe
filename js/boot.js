/* Arranque: base de la API, año del pie de página y service worker.
   Va en un archivo propio (no inline) para poder usar una CSP estricta. */
(function () {
  var staticDevPorts = ['5500', '5501']; /* Live Server: el backend corre en :4000 */
  var isFile = window.location.protocol === 'file:';
  window.HodeApiBase = window.HodeApiBase || (
    isFile || staticDevPorts.indexOf(window.location.port) !== -1 ? 'http://localhost:4000' : window.location.origin
  );

  document.addEventListener('DOMContentLoaded', function () {
    var year = String(new Date().getFullYear());
    document.querySelectorAll('[data-current-year]').forEach(function (node) { node.textContent = year; });
  });

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    /* Si una versión antigua del service worker sirvió archivos viejos, recarga una sola vez al actualizarse. */
    var hadController = Boolean(navigator.serviceWorker.controller);
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !reloaded) { reloaded = true; window.location.reload(); }
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* sin SW la app sigue funcionando */ });
    });
  }
})();
