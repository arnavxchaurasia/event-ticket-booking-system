type GsapModule = typeof import('gsap');

let gsapPromise: Promise<GsapModule['default']> | null = null;

function loadGsap(): Promise<GsapModule['default']> {
  if (!gsapPromise) {
    gsapPromise = import('gsap').then((m) => m.default);
  }
  return gsapPromise;
}

/** True when the user or OS requests reduced motion. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function shouldSkipMotion(): boolean {
  return import.meta.env.MODE === 'test' || prefersReducedMotion();
}

/** Staggered entrance for hero elements (y + opacity, GPU-composited). */
export function animateHero(scope: HTMLElement | null): () => void {
  if (!scope || shouldSkipMotion()) return () => {};
  let cancelled = false;
  let ctx: { revert: () => void } | undefined;

  void loadGsap().then((gsap) => {
    if (cancelled) return;
    ctx = gsap.context(() => {
      gsap.from('[data-anim="hero"]', {
        y: 18,
        opacity: 0,
        duration: 0.52,
        stagger: 0.07,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, scope);
  });

  return () => {
    cancelled = true;
    ctx?.revert();
  };
}

/** Staggered entrance for card/list items; clears transform so CSS hover works. */
export function animateStagger(
  scope: HTMLElement | null,
  selector = '[data-anim="card"]',
): () => void {
  if (!scope || shouldSkipMotion()) return () => {};
  const targets = scope.querySelectorAll(selector);
  if (targets.length === 0) return () => {};

  let cancelled = false;
  let ctx: { revert: () => void } | undefined;

  void loadGsap().then((gsap) => {
    if (cancelled) return;
    ctx = gsap.context(() => {
      gsap.from(targets, {
        y: 16,
        opacity: 0,
        duration: 0.42,
        stagger: { amount: 0.28, from: 'start' },
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, scope);
  });

  return () => {
    cancelled = true;
    ctx?.revert();
  };
}

/** Crisp modal backdrop + dialog card entrance. */
export function animateModal(
  backdrop: HTMLElement | null,
  dialog: HTMLElement | null,
): () => void {
  if (shouldSkipMotion()) return () => {};
  let cancelled = false;
  let ctx: { revert: () => void } | undefined;

  void loadGsap().then((gsap) => {
    if (cancelled) return;
    ctx = gsap.context(() => {
      if (backdrop) {
        gsap.from(backdrop, {
          opacity: 0,
          duration: 0.2,
          ease: 'power2.out',
          clearProps: 'opacity',
        });
      }
      if (dialog) {
        gsap.from(dialog, {
          scale: 0.96,
          y: 12,
          opacity: 0,
          duration: 0.26,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      }
    });
  });

  return () => {
    cancelled = true;
    ctx?.revert();
  };
}

/** Smooth popover / filter drawer reveal. */
export function animatePopover(el: HTMLElement | null): () => void {
  if (!el || shouldSkipMotion()) return () => {};
  let cancelled = false;
  let ctx: { revert: () => void } | undefined;

  void loadGsap().then((gsap) => {
    if (cancelled) return;
    ctx = gsap.context(() => {
      gsap.from(el, {
        y: -8,
        scale: 0.98,
        opacity: 0,
        duration: 0.2,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    });
  });

  return () => {
    cancelled = true;
    ctx?.revert();
  };
}
