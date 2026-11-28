/* RENOTECH — main.js
   GSAP / ScrollTrigger / Lenis はCDN読み込み。失敗しても全コンテンツは表示されます。 */
(() => {
  const doc = document.documentElement;
  const body = document.body;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Header: スクロールで背景を付ける ---------- */
  const header = document.getElementById('header');
  const hero = document.querySelector('.hero');
  const spBar = document.getElementById('spBar');
  const onScroll = () => {
    const y = window.scrollY;
    const heroH = hero ? hero.offsetHeight : 600;
    header.classList.toggle('is-scrolled', y > heroH - 120);
    spBar && spBar.classList.toggle('is-show', y > heroH * 0.6);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Global menu ---------- */
  const btn = document.getElementById('menuBtn');
  const gnav = document.getElementById('gnav');
  const label = btn.querySelector('.menu-btn__label');
  let lenis = null;
  const setMenu = (open) => {
    gnav.classList.toggle('is-open', open);
    body.classList.toggle('is-menu-open', open);
    btn.setAttribute('aria-expanded', open);
    gnav.setAttribute('aria-hidden', !open);
    label.textContent = open ? label.dataset.close : label.dataset.open;
    if (lenis) open ? lenis.stop() : lenis.start();
    body.style.overflow = open ? 'hidden' : '';
    if (open) gnav.querySelector('a').focus({ preventScroll: true });
  };
  btn.addEventListener('click', () => setMenu(!gnav.classList.contains('is-open')));
  gnav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gnav.classList.contains('is-open')) { setMenu(false); btn.focus(); } });

  /* ---------- Works slider（ネイティブ横スクロール＋ボタン＋ドラッグ） ---------- */
  document.querySelectorAll('[data-slider]').forEach((slider) => {
    const track = slider.querySelector('[data-track]');
    const items = [...track.children];
    const prev = slider.querySelector('[data-prev]');
    const next = slider.querySelector('[data-next]');
    const cur = slider.querySelector('[data-current]');
    slider.querySelector('[data-total]').textContent = String(items.length).padStart(2, '0');
    const step = () => items[0].offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0);
    const update = () => {
      const max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
      cur.textContent = String(Math.min(items.length, Math.round(track.scrollLeft / step()) + 1)).padStart(2, '0');
    };
    prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();

    // マウスドラッグ（タッチは標準スクロールに任せる）
    let down = false, startX = 0, startL = 0, moved = false;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      down = true; moved = false; startX = e.clientX; startL = track.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) { moved = true; track.classList.add('is-drag'); }
      track.scrollLeft = startL - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      track.classList.remove('is-drag');
      if (moved) { // 最寄りのカードにスナップ
        const s = step();
        track.scrollTo({ left: Math.round(track.scrollLeft / s) * s, behavior: 'smooth' });
      }
    });
    track.addEventListener('click', (e) => { if (moved) e.preventDefault(); }, true);
  });

  /* ---------- Motion（GSAP） ---------- */
  if (reduce || !window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  doc.classList.add('is-motion');

  // 慣性スクロール（PCのみ）
  if (window.Lenis && window.matchMedia('(hover:hover) and (min-width:768px)').matches) {
    lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const id = a.getAttribute('href');
        if (id.length < 2) return;
        const el = document.querySelector(id);
        if (!el) return;
        e.preventDefault();
        setTimeout(() => lenis.scrollTo(el, { offset: id === '#top' ? 0 : -72, duration: 1.4 }), gnav.classList.contains('is-open') ? 50 : 0);
      });
    });
  }

  const mobile = window.matchMedia('(max-width:767px)').matches;
  const dist = mobile ? 16 : 24;

  // ① ヒーロー：写真がゆっくり引き、コピーが行マスクからせり上がる（ページで唯一の“主役”の動き）
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo('.hero__media img', { scale: 1.12 }, { scale: 1, duration: 2.6 }, 0)
    .to('.hero__lead[data-hero]', { opacity: 1, y: 0, duration: 1.2 }, 0.5)
    .to('.hero__title [data-hero]', { yPercent: 0, y: 0, duration: 1.4, stagger: 0.14 }, 0.7);

  // ヒーロー写真の微パララックス
  gsap.to('.hero__media', { yPercent: 12, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  // ② テキストのフェードアップ（一発再生）
  gsap.utils.toArray('[data-fade]').forEach((el) => {
    gsap.fromTo(el, { opacity: 0, y: dist }, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
  });

  // ③ 画像：clip-pathで下から開く＋中身はわずかに縮む
  gsap.utils.toArray('[data-reveal-img]').forEach((fig) => {
    const img = fig.querySelector('img');
    gsap.timeline({ scrollTrigger: { trigger: fig, start: 'top 85%', once: true } })
      .to(fig, { clipPath: 'inset(0 0 0% 0)', duration: 1.6, ease: 'expo.inOut' })
      .fromTo(img, { scale: 1.2 }, { scale: 1, duration: 2, ease: 'expo.out' }, 0.2);
  });

  // ④ コンセプトの写真は流れる速度を変えて奥行きを出す
  if (!mobile) {
    [['.concept__img--a', -8], ['.concept__img--b', 10], ['.concept__img--c', -14]].forEach(([sel, y]) => {
      gsap.to(sel, { yPercent: y, ease: 'none',
        scrollTrigger: { trigger: '.concept', start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  }

  // ⑤ 施工事例カード／記事は少しずつ遅れて現れる
  ScrollTrigger.batch('.work, .post-list li', {
    start: 'top 90%', once: true,
    onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: dist }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.08 })
  });

  // ⑥ 設計の流れ：縦線が上から引かれてステップが順に現れる
  gsap.fromTo('[data-step]', { opacity: 0, y: dist }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.12,
    scrollTrigger: { trigger: '.steps', start: 'top 80%', once: true } });

  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
