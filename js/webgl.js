/* RENOTECH — webgl.js
   WebGL が使えるかを判定して <html> に has-webgl / no-webgl を付けるだけ（3D の家は house.js）。 */
(() => {
  let ok = false;
  try { const c = document.createElement('canvas'); ok = !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); } catch (e) { ok = false; }
  document.documentElement.classList.add(ok && window.THREE ? 'has-webgl' : 'no-webgl');
})();
