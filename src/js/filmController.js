import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const CLIP_COUNT = 5;
const DEFAULT_DURATION = 6.0;
const FRAME_EPSILON = 0.042; // Keep inside last keyframe to avoid ended black frame
const SEEK_THRESHOLD = 0.014;

/**
 * Controls the pinned 5-clip scroll-scrubbed architectural film.
 * Uses all-intra HTML5 <video> elements with smooth GSAP ticker interpolation,
 * anti-black-flash standby layering, and synchronized editorial chapters.
 */
export function initFilmController({ onPrimaryReady } = {}) {
  const section = document.getElementById('film');
  const stage = document.getElementById('film-stage');
  const posterFallback = document.getElementById('film-poster-fallback');
  const greetingEl = document.getElementById('film-greeting');
  const errorNote = document.getElementById('film-error-note');

  const videos = Array.from({ length: CLIP_COUNT }, (_, i) =>
    document.getElementById(`film-v${i + 1}`)
  );

  if (!section || !stage || videos.some((v) => !v)) {
    onPrimaryReady?.();
    return null;
  }

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const useMobileClips =
    window.matchMedia('(max-width: 767px)').matches ||
    Boolean(navigator.connection?.saveData);

  const durations = new Array(CLIP_COUNT).fill(DEFAULT_DURATION);
  const failed = new Array(CLIP_COUNT).fill(false);
  const ready = new Array(CLIP_COUNT).fill(false);
  const pendingSeek = new Array(CLIP_COUNT).fill(null);

  let targetProgress = 0;
  let smoothProgress = 0;
  let activeIndex = 0;
  let greetingVisible = true;
  let hasSignaledReady = false;
  let trigger = null;

  const getClipUrl = (index) =>
    useMobileClips
      ? `/media/clip-${index + 1}-mobile.mp4`
      : `/media/clip-${index + 1}.mp4`;

  const getPosterUrl = (index) => `/media/poster-${index + 1}.jpg`;

  const signalPrimaryReady = () => {
    if (!hasSignaledReady) {
      hasSignaledReady = true;
      onPrimaryReady?.();
    }
  };

  // Sequentially upgrade preload priority so all 5 clips become scrub-ready without contention
  const upgradePreload = (index) => {
    if (index >= CLIP_COUNT) return;
    const v = videos[index];
    if (v.preload !== 'auto') {
      v.preload = 'auto';
      v.load();
    }
  };

  videos.forEach((video, idx) => {
    video.src = getClipUrl(idx);

    video.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(video.duration) && video.duration > 0.5) {
        durations[idx] = video.duration;
      }
      // Prime first frame in GPU texture cache without playing
      try {
        video.currentTime = 0.001;
      } catch {
        // Ignore if browser rejects early seek before data
      }
    });

    const markReady = () => {
      ready[idx] = true;
      if (pendingSeek[idx] !== null && !video.seeking) {
        try {
          video.currentTime = pendingSeek[idx];
        } catch {
          // Ignore transient seek
        }
        pendingSeek[idx] = null;
      }
      if (idx === 0) {
        signalPrimaryReady();
        upgradePreload(1);
        upgradePreload(2);
      } else if (idx === 1) {
        upgradePreload(3);
        upgradePreload(4);
      }
    };

    video.addEventListener('loadeddata', markReady, { once: true });
    video.addEventListener('canplay', markReady, { once: true });

    video.addEventListener('seeked', () => {
      const queued = pendingSeek[idx];
      if (queued !== null && Math.abs(video.currentTime - queued) > SEEK_THRESHOLD) {
        pendingSeek[idx] = null;
        try {
          video.currentTime = queued;
        } catch {
          // Ignore transient seek error
        }
      } else {
        pendingSeek[idx] = null;
      }
    });

    video.addEventListener('error', () => {
      failed[idx] = true;
      if (idx === 0) {
        signalPrimaryReady();
      }
      if (failed.filter(Boolean).length >= 2 && errorNote) {
        errorNote.hidden = false;
      }
    });
  });

  // Safety timeout so preloader never stalls if a network edge is slow
  window.setTimeout(signalPrimaryReady, 2200);

  const getTotalDuration = () => durations.reduce((acc, d) => acc + d, 0);

  const mapProgressToClip = (progress) => {
    const clamped = Math.max(0, Math.min(1, progress));
    const total = getTotalDuration();
    const globalTime = clamped * total;

    let elapsed = 0;
    for (let i = 0; i < CLIP_COUNT; i++) {
      const clipDur = durations[i];
      if (globalTime <= elapsed + clipDur || i === CLIP_COUNT - 1) {
        const rawLocal = globalTime - elapsed;
        const localTime = Math.max(0, Math.min(clipDur - FRAME_EPSILON, rawLocal));
        return { index: i, localTime };
      }
      elapsed += clipDur;
    }
    return { index: 0, localTime: 0 };
  };

  const syncVideoLayer = (index, localTime) => {
    const targetVideo = videos[index];

    if (failed[index]) {
      if (posterFallback && posterFallback.getAttribute('src') !== getPosterUrl(index)) {
        posterFallback.src = getPosterUrl(index);
      }
      videos.forEach((v) => v.classList.remove('is-active', 'is-standby'));
      activeIndex = index;
      return;
    }

    if (index !== activeIndex) {
      const prevVideo = videos[activeIndex];
      // Keep poster matching target frame underneath in case decode takes 1 frame
      if (posterFallback && posterFallback.getAttribute('src') !== getPosterUrl(index)) {
        posterFallback.src = getPosterUrl(index);
      }

      if (targetVideo.readyState >= 2) {
        videos.forEach((v, i) => {
          v.classList.toggle('is-active', i === index);
          v.classList.toggle('is-standby', i === activeIndex);
        });
        activeIndex = index;
      } else if (prevVideo) {
        prevVideo.classList.add('is-standby');
      }
    }

    // Also keep adjacent clips primed at their matching cut edges (forward and reverse)
    if (index + 1 < CLIP_COUNT && videos[index + 1].readyState >= 1 && !videos[index + 1].seeking) {
      if (videos[index + 1].currentTime > 0.1) {
        videos[index + 1].currentTime = 0.001;
      }
    }
    if (index - 1 >= 0 && videos[index - 1].readyState >= 1 && !videos[index - 1].seeking) {
      const tailTime = Math.max(0, durations[index - 1] - FRAME_EPSILON);
      if (Math.abs(videos[index - 1].currentTime - tailTime) > 0.1) {
        videos[index - 1].currentTime = tailTime;
      }
    }

    // Ensure target and neighbor clips are upgraded to preload="auto"
    upgradePreload(index);
    if (index + 1 < CLIP_COUNT) upgradePreload(index + 1);
    if (index - 1 >= 0) upgradePreload(index - 1);

    if (targetVideo.readyState >= 1) {
      if (!targetVideo.seeking) {
        if (Math.abs(targetVideo.currentTime - localTime) > SEEK_THRESHOLD) {
          try {
            targetVideo.currentTime = localTime;
          } catch {
            // Ignore transient seek exception
          }
        }
      } else {
        pendingSeek[index] = localTime;
      }
    } else {
      pendingSeek[index] = localTime;
    }
  };

  const renderAtProgress = (progress) => {
    const { index, localTime } = mapProgressToClip(progress);
    syncVideoLayer(index, localTime);
  };

  // Ticker interpolation for buttery forward & reverse scrubbing
  let lastRenderedProgress = -1;
  const tick = (_time, deltaTime) => {
    if (prefersReducedMotion.matches) return;

    const dt = Math.min(0.05, (deltaTime || 16.67) / 1000);
    const diff = targetProgress - smoothProgress;

    if (Math.abs(diff) > 0.00018) {
      const factor = 1 - Math.exp(-12 * dt);
      smoothProgress += diff * factor;
    } else {
      smoothProgress = targetProgress;
    }

    if (Math.abs(smoothProgress - lastRenderedProgress) > 0.0001 || videos[activeIndex]?.readyState < 2) {
      lastRenderedProgress = smoothProgress;
      renderAtProgress(smoothProgress);
    }
  };

  gsap.ticker.add(tick);

  const setGreetingVisible = (visible) => {
    if (!greetingEl || visible === greetingVisible) return;
    greetingVisible = visible;
    greetingEl.setAttribute('aria-hidden', visible ? 'false' : 'true');

    if (prefersReducedMotion.matches) {
      gsap.set(greetingEl, { opacity: visible ? 1 : 0, y: 0 });
      return;
    }

    gsap.to(greetingEl, {
      opacity: visible ? 1 : 0,
      y: visible ? 0 : -14,
      duration: visible ? 0.4 : 0.24,
      ease: 'power2.out',
      overwrite: true,
    });
  };

  // Pin the cinematic video stage with ScrollTrigger
  const setupScrollTrigger = () => {
    trigger?.kill();

    if (prefersReducedMotion.matches) {
      // Static accessible storyboard mode under reduced-motion preference
      renderAtProgress(0);
      return;
    }

    trigger = ScrollTrigger.create({
      trigger: section,
      start: 'top top',
      end: '+=520%',
      pin: true,
      scrub: true,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        targetProgress = self.progress;
        setGreetingVisible(self.progress <= 0.004);
      },
    });
  };

  setupScrollTrigger();
  prefersReducedMotion.addEventListener('change', setupScrollTrigger);

  // Initial state
  renderAtProgress(0);

  return {
    destroy() {
      gsap.ticker.remove(tick);
      trigger?.kill();
      prefersReducedMotion.removeEventListener('change', setupScrollTrigger);
    },
  };
}
