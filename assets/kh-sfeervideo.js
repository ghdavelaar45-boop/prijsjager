'use strict';
// Local illustrative clips: no sound, no third-party requests, no playing off-screen.
(() => {
  const videos = [...document.querySelectorAll('video[data-kh-sfeer]')];
  if (!videos.length || !('IntersectionObserver' in window)) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const visible = new Set(), userPaused = new WeakSet(), automaticPause = new WeakSet();
  function pause(video) {
    if (!video.paused) { automaticPause.add(video); video.pause(); }
  }
  function update() {
    const candidate = !document.hidden && !motion.matches && !connection?.saveData
      ? videos.find(v => visible.has(v) && !userPaused.has(v)) : null;
    for (const v of videos) {
      if (!visible.has(v) || document.hidden || (candidate && candidate !== v)) pause(v);
    }
    if (candidate?.paused && !videos.some(v => !v.paused)) {
      candidate.muted = true;
      candidate.play().catch(() => { /* Native controls remain usable if autoplay is blocked. */ });
    }
  }
  for (const video of videos) {
    video.muted = true;
    video.addEventListener('pause', () => {
      if (!automaticPause.delete(video)) userPaused.add(video);
    });
    video.addEventListener('play', () => {
      userPaused.delete(video);
      if (document.hidden || !visible.has(video)) { pause(video); return; }
      for (const other of videos) if (other !== video) pause(other);
    });
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.55) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    update();
  }, { threshold: [0, 0.55] });
  videos.forEach(v => observer.observe(v));
  document.addEventListener('visibilitychange', update);
  motion.addEventListener?.('change', () => {
    if (motion.matches) videos.forEach(pause);
    update();
  });
  connection?.addEventListener?.('change', () => {
    if (connection.saveData) videos.forEach(pause);
    update();
  });
})();
