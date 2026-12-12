import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from './motion.ts';

export type Theme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'theme';
const TRANSITION_STYLE_ID = 'theme-transition-dynamic-style';

interface ViewTransitionLike {
  ready?: Promise<unknown>;
  finished?: Promise<unknown>;
}

/** Resolve initial theme from localStorage, dataset, or prefers-color-scheme (default: dark). */
export function getInitialTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage access errors (private browsing / tests)
  }

  const fromDom = document.documentElement.dataset.theme;
  if (fromDom === 'light' || fromDom === 'dark') {
    return fromDom;
  }

  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: light)').matches
  ) {
    return 'light';
  }
  return 'dark';
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme === 'light' ? '#f7f5f0' : '#0e0e13';
  }
}

function injectCircleTransitionStyle(
  x: number,
  y: number,
  initialRadius: number,
  endRadius: number,
): void {
  document.getElementById(TRANSITION_STYLE_ID)?.remove();

  const style = document.createElement('style');
  style.id = TRANSITION_STYLE_ID;
  style.textContent = `
    ::view-transition-old(root) {
      animation: none !important;
      z-index: 1 !important;
    }
    ::view-transition-new(root) {
      animation: theme-circle-grow 650ms cubic-bezier(0.22, 1, 0.36, 1) forwards !important;
      mix-blend-mode: normal !important;
      z-index: 999999 !important;
    }
    @keyframes theme-circle-grow {
      0% { clip-path: circle(0px at ${x}px ${y}px); }
      12% { clip-path: circle(${initialRadius}px at ${x}px ${y}px); }
      100% { clip-path: circle(${endRadius}px at ${x}px ${y}px); }
    }
  `;
  document.head.appendChild(style);
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(
    (e?: MouseEvent<HTMLButtonElement>) => {
      const next: Theme = theme === 'dark' ? 'light' : 'dark';
      const commit = () => {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // Ignore storage errors
        }
        applyTheme(next);
        flushSync(() => {
          setTheme(next);
        });
      };

      const doc = document as unknown as {
        startViewTransition?: (cb: () => void) => ViewTransitionLike;
      };

      if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
        commit();
        return;
      }

      const el = e?.currentTarget;
      let x = Math.round(window.innerWidth - 48);
      let y = 32;
      let initialRadius = 18;

      if (el && typeof el.getBoundingClientRect === 'function') {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          x = Math.round(rect.left + rect.width / 2);
          y = Math.round(rect.top + rect.height / 2);
          initialRadius = Math.round(rect.width / 2);
        }
      }

      const endRadius = Math.ceil(
        Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y),
        ),
      );

      injectCircleTransitionStyle(
        Math.trunc(x),
        Math.trunc(y),
        Math.trunc(initialRadius),
        Math.trunc(endRadius),
      );

      const transition = doc.startViewTransition(commit);
      const cleanup = () => {
        document.getElementById(TRANSITION_STYLE_ID)?.remove();
      };
      if (transition?.finished) {
        transition.finished.then(cleanup, cleanup);
      } else {
        setTimeout(cleanup, 750);
      }
    },
    [theme],
  );

  return { theme, toggleTheme };
}
