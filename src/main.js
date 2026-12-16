import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initFilmController } from './js/filmController.js';
import { initDialogs } from './js/enquiryDialog.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function dismissPreloader(onCompleteCallback) {
  const preloader = document.getElementById('preloader');
  const fill = document.getElementById('preloader-fill');
  const status = document.getElementById('preloader-status');

  if (!preloader) {
    onCompleteCallback?.();
    return;
  }

  if (fill) fill.style.transform = 'scaleX(1)';
  if (status) status.textContent = 'Atelier ready';

  if (prefersReducedMotion) {
    preloader.remove();
    onCompleteCallback?.();
    return;
  }

  gsap.to(preloader, {
    opacity: 0,
    duration: 0.75,
    delay: 0.12,
    ease: 'power2.out',
    onComplete: () => {
      preloader.remove();
      onCompleteCallback?.();
    },
  });
}

function initEditorialAnimations() {
  if (prefersReducedMotion) return;

  // Material Collection staggered cards + gentle alternating parallax
  document.querySelectorAll('.reveal-card').forEach((card, idx) => {
    gsap.fromTo(
      card,
      { opacity: 0, y: 42 },
      {
        opacity: 1,
        y: 0,
        duration: 0.95,
        delay: idx * 0.08,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: card,
          start: 'top 86%',
          once: true,
        },
      }
    );

    const parallaxAmt = Number(card.dataset.parallax || 0);
    if (parallaxAmt !== 0 && window.matchMedia('(min-width: 961px)').matches) {
      gsap.to(card, {
        y: () => parallaxAmt * -360,
        ease: 'none',
        scrollTrigger: {
          trigger: '#collection',
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      });
    }
  });

  // Philosophy & Enquiry deliberate typography reveals
  document.querySelectorAll('.reveal-line').forEach((el) => {
    gsap.fromTo(
      el,
      { opacity: 0, y: 28 },
      {
        opacity: 1,
        y: 0,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 88%',
          once: true,
        },
      }
    );
  });

  // Section header intro reveal
  document.querySelectorAll('.reveal-group').forEach((el) => {
    gsap.fromTo(
      el,
      { opacity: 0, y: 24 },
      {
        opacity: 1,
        y: 0,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 86%',
          once: true,
        },
      }
    );
  });
}

function initHeaderAndNavigation() {
  const header = document.getElementById('site-header');
  const navLinks = Array.from(document.querySelectorAll('.site-nav a'));

  const setActiveNav = (id) => {
    navLinks.forEach((link) => {
      link.classList.toggle('is-active', link.getAttribute('href') === `#${id}`);
    });
  };

  if (header) {
    const showHeader = () => {
      header.classList.remove('is-hidden');
      header.removeAttribute('inert');
      if (prefersReducedMotion) {
        gsap.set(header, { yPercent: 0, autoAlpha: 1 });
      } else {
        gsap.to(header, {
          yPercent: 0,
          autoAlpha: 1,
          duration: 0.55,
          ease: 'power3.out',
          overwrite: true,
        });
      }
    };

    const hideHeader = () => {
      header.setAttribute('inert', '');
      if (prefersReducedMotion) {
        header.classList.add('is-hidden');
        gsap.set(header, { yPercent: -100, autoAlpha: 0 });
      } else {
        gsap.to(header, {
          yPercent: -100,
          autoAlpha: 0,
          duration: 0.35,
          ease: 'power2.in',
          overwrite: true,
          onComplete: () => header.classList.add('is-hidden'),
        });
      }
    };

    // Hide navbar while pinned film scroll animation is happening; reveal from top once complete
    gsap.set(header, { yPercent: -100, autoAlpha: 0 });
    header.setAttribute('inert', '');

    ScrollTrigger.create({
      trigger: '#collection',
      start: 'top 92%',
      end: 'max',
      onEnter: showHeader,
      onLeaveBack: hideHeader,
    });

    // Collection + Philosophy: light ivory/travertine surface
    ScrollTrigger.create({
      trigger: '#collection',
      start: 'top top+=80',
      endTrigger: '#philosophy',
      end: 'bottom top+=80',
      onEnter: () => {
        header.classList.remove('is-dark-surface');
        header.classList.add('is-light-surface');
      },
      onEnterBack: () => {
        header.classList.remove('is-dark-surface');
        header.classList.add('is-light-surface');
      },
    });

    // Individual nav highlight triggers
    ['film', 'collection', 'philosophy', 'enquiry'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      ScrollTrigger.create({
        trigger: el,
        start: 'top center',
        end: 'bottom center',
        onEnter: () => setActiveNav(id),
        onEnterBack: () => setActiveNav(id),
      });
    });

    // Enquiry: dark charcoal surface
    ScrollTrigger.create({
      trigger: '#enquiry',
      start: 'top top+=80',
      end: 'bottom bottom',
      onEnter: () => {
        header.classList.remove('is-light-surface');
        header.classList.add('is-dark-surface');
      },
      onEnterBack: () => {
        header.classList.remove('is-light-surface');
        header.classList.add('is-dark-surface');
      },
    });
  }

  // Smooth anchor scrolling across all internal #links
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href')?.slice(1);
      if (!targetId) return;
      const target = document.getElementById(targetId);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    });
  });

  // Fallback for top scroll progress indicator when CSS animation-timeline: scroll() is absent
  if (!CSS.supports('animation-timeline', 'scroll()') && !prefersReducedMotion) {
    const progressEl = document.getElementById('page-progress');
    if (progressEl) {
      const updateProgress = () => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
        progressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
      };
      window.addEventListener('scroll', updateProgress, { passive: true });
      updateProgress();
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initDialogs();

  let preloaderClosed = false;
  const finishBoot = () => {
    if (preloaderClosed) return;
    preloaderClosed = true;
    dismissPreloader(() => {
      initEditorialAnimations();
      ScrollTrigger.refresh();
    });
  };

  initFilmController({
    onPrimaryReady: finishBoot,
  });

  // Register header and section triggers after film pin so pin-spacer offsets are accurate
  initHeaderAndNavigation();
  ScrollTrigger.refresh();
});
