/* Pregunta al servidor qué funciones están realmente conectadas, para no prometer lo que no existe. */
(function () {
  var config = { demoMode: false, paymentsEnabled: false, socialLoginEnabled: false, emailVerificationEnabled: false };
  window.HodeConfig = config;

  function apply() {
    document.querySelectorAll('[data-social-group]').forEach(function (node) {
      node.hidden = !config.socialLoginEnabled;
    });

    if (config.demoMode && !document.getElementById('demo-banner')) {
      var banner = document.createElement('div');
      banner.id = 'demo-banner';
      banner.className = 'demo-banner';
      banner.setAttribute('role', 'note');
      banner.textContent = 'Modo demostración: pagos, suscripciones y accesos sociales son simulados.';
      document.body.insertBefore(banner, document.body.firstChild);
    }
    document.documentElement.setAttribute('data-payments', config.paymentsEnabled ? 'on' : 'off');
    window.dispatchEvent(new CustomEvent('hode:configReady', { detail: config }));
  }

  fetch((window.HodeApiBase || '') + '/api/config', { credentials: 'include' })
    .then(function (response) { return response.ok ? response.json() : {}; })
    .then(function (data) {
      config.demoMode = Boolean(data.demoMode);
      config.paymentsEnabled = Boolean(data.paymentsEnabled);
      config.socialLoginEnabled = Boolean(data.socialLoginEnabled);
      config.emailVerificationEnabled = Boolean(data.emailEnabled);
    })
    .catch(function () { /* sin respuesta: se asume todo desactivado */ })
    .then(apply);
})();
