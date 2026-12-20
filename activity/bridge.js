// Se carga en game.html (dentro del iframe de la Activity). No cambia el motor: solo avisa al shell cuando se guarda
// y evita que las flechas/espacio desplacen la página.
(function () {
  var P = 'undertale_web:';
  try {
    if (window.parent !== window && window.Storage) {
      var S = Storage.prototype, set = S.setItem, rem = S.removeItem, clr = S.clear;
      var ping = function (k) { if (k == null || String(k).indexOf(P) === 0) { try { parent.postMessage({ ut: 'dirty' }, location.origin); } catch (e) { /* */ } } };
      S.setItem = function (k) { var r = set.apply(this, arguments); ping(k); return r; };
      S.removeItem = function (k) { var r = rem.apply(this, arguments); ping(k); return r; };
      S.clear = function () { var r = clr.apply(this, arguments); ping(null); return r; };
    }
  } catch (e) { /* sin almacenamiento */ }
  var BLOCK = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
  window.addEventListener('keydown', function (e) { if (BLOCK.indexOf(e.key) >= 0) e.preventDefault(); }, { passive: false });
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();
