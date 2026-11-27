/* Utilidades compartidas. Debe cargarse antes que el resto de módulos. */
(function () {
  var MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  /** Escapa texto para insertarlo en HTML o en un atributo entre comillas. */
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) { return MAP[ch]; });
  }

  window.HodeUtil = { esc: esc };
})();
