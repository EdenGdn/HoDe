/* Estado global de la interfaz: marca <body> cuando hay sesión para mostrar/ocultar elementos de usuario. */
(function () {
  function set(on) { document.body.classList.toggle('is-authenticated', on); }
  window.addEventListener('hode:authCompleted', function () { set(true); });
  window.addEventListener('hode:authLogout', function () { set(false); });
  document.addEventListener('DOMContentLoaded', function () {
    set(Boolean(window.HodeAuth && window.HodeAuth.isAuthenticated && window.HodeAuth.isAuthenticated()));
  });
})();
