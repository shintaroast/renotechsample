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
    const bar = slider.querySelector('.slider__progress b');
    const step = () => items[1].offsetLeft - items[0].offsetLeft;
    const update = () => {
      const max = Math.max(1, track.scrollWidth - track.clientWidth);
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max - 2;
      const visible = Math.max(1, Math.floor((track.clientWidth + 4) / step()));
      const idx = track.scrollLeft >= max - 2 ? items.length - visible + 1 : Math.round(track.scrollLeft / step()) + 1;
      cur.textContent = String(Math.min(items.length, idx)).padStart(2, '0');
      // 見えている範囲 ÷ 全体 をバーの長さ、スクロール位置をバーの位置に
      const ratio = track.clientWidth / track.scrollWidth;
      if (bar) { bar.style.width = (ratio * 100) + '%'; bar.style.transform = `translateX(${(track.scrollLeft / max) * (1 / ratio - 1) * 100}%)`; }
    };
    // カード位置を直接指定して送る（最後は右端ぴったりで止まる）
    const goTo = (i) => {
      const max = track.scrollWidth - track.clientWidth;
      const i2 = Math.max(0, Math.min(items.length - 1, i));
      track.scrollTo({ left: Math.min(max, items[i2].offsetLeft - items[0].offsetLeft), behavior: 'smooth' });
    };
    const nowIdx = () => Math.round(track.scrollLeft / step());
    prev.addEventListener('click', () => goTo(track.scrollLeft >= track.scrollWidth - track.clientWidth - 2 ? Math.ceil((track.scrollWidth - track.clientWidth) / step()) - 1 : nowIdx() - 1));
    next.addEventListener('click', () => goTo(nowIdx() + 1));
    track.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); goTo(nowIdx() + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(nowIdx() - 1); } });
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

  /* ---------- ヒーロー：写真がゆっくり寄りながら、静かに重なって切り替わる ---------- */
  const hs = document.querySelector('[data-hero-slider]');
  if (hs) {
    const slides = [...hs.querySelectorAll('.hero__slide')];
    const dots = [...hs.querySelectorAll('.hero__dot')];
    const cap = hs.querySelector('.hero__work');
    const tEl = hs.querySelector('[data-hero-title]'), mEl = hs.querySelector('[data-hero-meta]'), iEl = hs.querySelector('[data-hero-idx]');
    const HOLD = 6500;
    let cur = 0, timer = null;
    const fillDot = (i) => dots.forEach((d, k) => {
      const b = d.querySelector('b');
      b.style.transition = 'none'; b.style.transform = k < i ? 'scaleX(1)' : 'scaleX(0)';
      if (k === i && !reduce) { b.offsetWidth; b.style.transition = `transform ${HOLD}ms linear`; b.style.transform = 'scaleX(1)'; }
    });
    const go = (n) => {
      if (n === cur) return;
      const prevEl = slides[cur], nextEl = slides[n];
      slides.forEach((s) => s.classList.remove('is-leaving'));
      prevEl.classList.remove('is-active'); prevEl.classList.add('is-leaving');
      nextEl.classList.add('is-active');
      setTimeout(() => prevEl.classList.remove('is-leaving'), 2300);
      cur = n;
      cap.classList.add('is-out');
      setTimeout(() => { tEl.textContent = nextEl.dataset.title; mEl.textContent = nextEl.dataset.meta; iEl.textContent = String(n + 1).padStart(2, '0'); cap.classList.remove('is-out'); }, 600);
      fillDot(n); schedule();
    };
    const schedule = () => { clearTimeout(timer); if (!reduce) timer = setTimeout(() => go((cur + 1) % slides.length), HOLD); };
    dots.forEach((d, k) => d.addEventListener('click', () => go(k)));
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else schedule(); });
    window.addEventListener('rt:intro', () => { fillDot(0); schedule(); }, { once: true });
  }

  /* ---------- 設計の流れ：工程を選ぶと写真と説明が切り替わる ---------- */
  document.querySelectorAll('[data-process]').forEach((root) => {
    const items = [...root.querySelectorAll('[data-process-item]')];
    const figs = [...root.querySelectorAll('[data-process-fig]')];
    const set = (i) => items.forEach((it, k) => {
      it.classList.toggle('is-active', k === i);
      it.querySelector('.process__tab').setAttribute('aria-expanded', k === i);
      figs[k] && figs[k].classList.toggle('is-active', k === i);
    });
    items.forEach((it, k) => {
      const tab = it.querySelector('.process__tab');
      tab.addEventListener('click', () => set(k));
      if (matchMedia('(hover:hover) and (min-width:901px)').matches) tab.addEventListener('pointerenter', () => set(k));
    });
  });

  /* ---------- 施工事例の上だけ「ドラッグ」カーソル ---------- */
  const cursor = document.getElementById('cursor');
  const track = document.querySelector('[data-track]');
  if (cursor && track && matchMedia('(hover:hover) and (min-width:768px)').matches) {
    let cx = 0, cy = 0, tx = 0, ty = 0;
    track.classList.add('has-cursor');
    window.addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    track.addEventListener('pointerenter', () => cursor.classList.add('is-show'));
    track.addEventListener('pointerleave', () => cursor.classList.remove('is-show'));
    const loop = () => { cx += (tx - cx) * .18; cy += (ty - cy) * .18; cursor.style.translate = `${cx}px ${cy}px`; requestAnimationFrame(loop); };
    loop();
  }

  /* ---------- Motion（GSAP） ---------- */
  if (reduce || !window.gsap || !window.ScrollTrigger) {
    doc.classList.remove('is-loading');
    window.dispatchEvent(new Event('rt:intro'));
    return;
  }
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

  // ① ローダー → ヒーロー（ページで唯一の“主役”の動き）
  const heroIntro = () => {
    window.dispatchEvent(new Event('rt:intro'));
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .fromTo('.hero__media', { opacity: 0 }, { opacity: 1, duration: 1.8, ease: 'power2.out' }, 0)
      .to('.hero__lead[data-hero]', { opacity: 1, y: 0, duration: 1.2 }, 0.6)
      .to('.hero__title [data-hero]', { yPercent: 0, y: 0, duration: 1.4, stagger: 0.14 }, 0.8)
      .from('[data-hero-cap], .hero__scroll', { opacity: 0, y: 12, duration: 1.2 }, 1.3);
  };
  const loader = document.getElementById('loader');
  if (doc.classList.contains('is-loading')) {
    try { sessionStorage.setItem('rtLoaded', '1'); } catch (e) {}
    gsap.timeline({ delay: 1.45, onComplete: () => doc.classList.remove('is-loading') })
      .to(loader, { clipPath: 'inset(0 0 100% 0)', duration: 1, ease: 'expo.inOut' })
      .add(heroIntro, '-=0.45');
  } else {
    heroIntro();
  }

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

  // ⑥ 設計の流れ：工程が順に現れる
  gsap.fromTo('.process__item', { opacity: 0, y: dist }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.process__list', start: 'top 82%', once: true } });

  // ⑦ 矢印ボタンは少しだけカーソルに吸い寄せられる（PCのみ）
  if (matchMedia('(hover:hover)').matches) {
    document.querySelectorAll('.more .arrow-circle, .arrow-btn').forEach((el) => {
      const host = el.closest('a, button') || el;
      const xTo = gsap.quickTo(el, 'x', { duration: .6, ease: 'elastic.out(1,0.4)' });
      const yTo = gsap.quickTo(el, 'y', { duration: .6, ease: 'elastic.out(1,0.4)' });
      host.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); xTo((e.clientX - r.left - r.width / 2) * .3); yTo((e.clientY - r.top - r.height / 2) * .3); });
      host.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
    });
  }

  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
