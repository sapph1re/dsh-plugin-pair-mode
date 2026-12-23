window.__ModuleLoader__.load({
  id: 'dsh-plugin-pair-mode',
  factory(require) {
    const React = require('react');
    let ReactDOM = null;
    try { ReactDOM = require('react-dom'); } catch {}
    const h = React.createElement;
    const { useState, useEffect, useCallback, useRef } = React;

    const API_BASE = '/dsh-pair-mode-api';
    const STYLE_ID = 'dshpm-styles';

    const CSS = `
      .dshpm-pill {
        appearance: none;
        border: 1px solid transparent; background: transparent;
        color: var(--dsw-alias-label-secondary, #94a3b8);
        border-radius: var(--dsw-radius-sm, 7px);
        padding: 0 8px; height: 26px; font-size: 11.5px; font-weight: 500;
        cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
        max-width: 210px; min-width: 0; white-space: nowrap;
        transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
      }
      .dshpm-pill:hover, .dshpm-pill[data-open="true"] {
        background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.14));
        color: var(--dsw-alias-label-primary, #f8fafc);
      }
      .dshpm-pill[data-active="true"] {
        background: rgba(2,132,199,0.12);
        border-color: rgba(2,132,199,0.32);
        color: var(--dsw-alias-label-primary, #f8fafc);
      }
      .dshpm-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
      .dshpm-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; background: #16a34a; }
      .dshpm-popover {
        position: fixed; z-index: 9999;
        background: var(--dsw-alias-bg-layer-0, #16181d);
        color: var(--dsw-alias-label-primary, #f3f4f6);
        border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
        border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,0.34);
        padding: 12px 13px; font-size: 12px;
        display: flex; flex-direction: column; gap: 9px; overflow-y: auto;
      }
      .dshpm-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .dshpm-title { font-size: 13px; font-weight: 650; display: inline-flex; align-items: center; gap: 6px; }
      .dshpm-switch {
        position: relative; width: 34px; height: 19px; border-radius: 999px; border: none;
        background: rgba(128,128,128,0.34); cursor: pointer; padding: 0; transition: background 0.14s ease;
      }
      .dshpm-switch[data-on="true"] { background: #0284c7; }
      .dshpm-switch::after {
        content: ''; position: absolute; top: 2px; left: 2px; width: 15px; height: 15px;
        border-radius: 50%; background: #fff; transition: transform 0.14s ease;
      }
      .dshpm-switch[data-on="true"]::after { transform: translateX(15px); }
      .dshpm-pair-box {
        display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px;
        padding: 8px 10px; border-radius: 8px;
        background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.08));
        border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2));
      }
      .dshpm-k { font-size: 10px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; opacity: 0.62; }
      .dshpm-v { font-size: 11.5px; font-weight: 600; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dshpm-btn {
        height: 26px; padding: 0 9px; border-radius: 6px;
        border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
        background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.1));
        color: inherit; font-size: 11.5px; font-weight: 500; cursor: pointer;
        display: inline-flex; align-items: center; gap: 4px;
      }
      .dshpm-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.2)); }
      .dshpm-btn:disabled { opacity: 0.5; cursor: default; }
      .dshpm-select {
        width: 100%; height: 28px; border-radius: 6px; padding: 0 8px;
        border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
        background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.1));
        color: inherit; font-size: 11.5px;
      }
      .dshpm-sep { border: 0; height: 1px; margin: 1px 0; background: var(--dsw-alias-border-l2, rgba(128,128,128,0.2)); }
      .dshpm-notice {
        padding: 7px 9px; border-radius: 7px; font-size: 11.5px; line-height: 1.4;
        display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;
        background: rgba(220,38,38,0.14); border: 1px solid rgba(220,38,38,0.34); color: #fca5a5;
      }
      .dshpm-checklist { display: flex; flex-direction: column; gap: 4px; }
      .dshpm-check-item { display: flex; align-items: flex-start; gap: 6px; font-size: 11.5px; line-height: 1.35; }
      .dshpm-check-mark { font-weight: 700; flex-shrink: 0; opacity: 0.6; }
      .dshpm-check-item.done { opacity: 0.65; }
      .dshpm-check-item.done .dshpm-check-mark { color: #16a34a; opacity: 1; }
      .dshpm-verdict {
        padding: 6px 8px; border-radius: 7px;
        border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.18));
        background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.06));
        display: flex; flex-direction: column; gap: 3px;
      }
      .dshpm-verdict.clickable { cursor: pointer; transition: border-color 0.12s ease, background 0.12s ease; }
      .dshpm-verdict.clickable:hover { border-color: rgba(2,132,199,0.5); background: rgba(2,132,199,0.08); }
      .dshpm-verdict-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 10.5px; }
      .dshpm-vbadge {
        padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 600;
        background: rgba(2,132,199,0.16); color: #38bdf8;
      }
      .dshpm-vbadge.approve_continue { background: rgba(22,163,74,0.16); color: #4ade80; }
      .dshpm-vbadge.interrupt_and_redirect { background: rgba(220,38,38,0.18); color: #f87171; }
      .dshpm-vbadge.swap_roles { background: rgba(168,85,247,0.18); color: #c084fc; }
      .dshpm-time { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10px; opacity: 0.62; }
      .dshpm-note { font-size: 11.5px; line-height: 1.38; opacity: 0.9; word-break: break-word; }
      [data-dshpm-nav-msg="1"] {
        border-left: 3px solid #0284c7 !important;
        background: linear-gradient(90deg, rgba(2,132,199,0.11), rgba(2,132,199,0.02)) !important;
        border-radius: 8px !important;
        padding-left: 10px !important;
      }
      .dshpm-jump-flash {
        outline: 2px solid #38bdf8 !important;
        outline-offset: 2px;
        transition: outline-color 0.8s ease;
      }
      .dshpm-hero-btn {
        appearance: none; border: 1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.28));
        background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.08));
        color: inherit; border-radius: 8px; padding: 5px 10px; font-size: 12px;
        cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
      }
      .dshpm-hero-btn[data-active="true"] { border-color: #0284c7; background: rgba(2,132,199,0.14); }
      .dshpm-cadence-box { display: flex; flex-direction: column; gap: 3px; }
      .dshpm-cadence-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .dshpm-range { width: 100%; height: 18px; margin: 0; accent-color: #0284c7; cursor: pointer; }
      .dshpm-cadence-scale { display: flex; justify-content: space-between; font-size: 9.5px; opacity: 0.65; }
    `;

    async function apiJson(path, { method = 'GET', body } = {}) {
      const init = { method, credentials: 'same-origin', headers: {} };
      if (body !== undefined) {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      const res = await fetch(`${API_BASE}${path}`, init);
      const txt = await res.text();
      let data = {};
      try { data = txt ? JSON.parse(txt) : {}; } catch {}
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    }

    function shortModel(key) {
      const raw = String(key || '').trim();
      if (!raw) return '—';
      const idx = raw.indexOf('/');
      const m = idx > 0 ? raw.slice(idx + 1) : raw;
      return m.length > 22 ? `${m.slice(0, 20)}…` : m;
    }

    function formatLocalTime(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      const now = new Date();
      const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
      try {
        return sameDay
          ? new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d)
          : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
      } catch {
        return d.toLocaleTimeString();
      }
    }

    function jumpToVerdictInChat(verdict) {
      if (typeof document === 'undefined' || !verdict) return false;
      window.__dshpmAllowScrollUntil = Date.now() + 900;
      const vid = verdict.id || '';
      let target = vid ? document.querySelector(`[data-dshpm-verdict-id="${CSS.escape ? CSS.escape(vid) : vid}"]`) : null;
      if (!target) {
        const snippet = String(verdict.note || '').trim().slice(0, 40);
        const nodes = document.querySelectorAll('article, [role="listitem"], [class*="message"], [class*="Message"], p, div');
        for (const el of nodes) {
          if (el.closest?.('.dshpm-popover')) continue;
          const t = el.textContent || '';
          if ((vid && t.includes(vid)) || (snippet.length >= 12 && t.includes('[NAVIGATOR') && t.includes(snippet))) {
            target = el;
            break;
          }
        }
      }
      if (!target) return false;
      try {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('dshpm-jump-flash');
        setTimeout(() => target.classList.remove('dshpm-jump-flash'), 1800);
        return true;
      } catch {
        return false;
      }
    }

    function startChatSteerHighlighter() {
      if (typeof document === 'undefined') return () => {};
      let rafId = null;
      let disposed = false;
      const scan = () => {
        rafId = null;
        if (disposed) return;
        const candidates = document.querySelectorAll('p, pre, div');
        for (const el of candidates) {
          if (el.closest?.('.dshpm-popover')) continue;
          if (el.getAttribute('data-dshpm-nav-msg') === '1') continue;
          if (el.children.length > 4) continue;
          const txt = el.textContent || '';
          if (!txt.includes('[NAVIGATOR ·') && !txt.includes('[NAVIGATOR VERDICT:')) continue;
          const card = el.closest('[class*="message"], [class*="Message"], article') || el;
          card.setAttribute('data-dshpm-nav-msg', '1');
          const m = txt.match(/vrd-[a-f0-9]+/i);
          if (m) card.setAttribute('data-dshpm-verdict-id', m[0]);
        }
      };
      const schedule = () => {
        if (disposed || rafId !== null) return;
        rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(scan) : setTimeout(scan, 50);
      };
      let obs = null;
      if (typeof MutationObserver !== 'undefined' && document.body) {
        obs = new MutationObserver(schedule);
        obs.observe(document.body, { childList: true, subtree: true });
      }
      schedule();
      return () => {
        disposed = true;
        if (obs) obs.disconnect();
      };
    }

    function startChatScrollGuard() {
      if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
      let disposed = false;
      let rafId = null;
      const restorers = new Map();
      const pinnedAway = new WeakMap();

      const allowUntil = (ms) => {
        const until = Date.now() + ms;
        if (!window.__dshpmAllowScrollUntil || until > window.__dshpmAllowScrollUntil) {
          window.__dshpmAllowScrollUntil = until;
        }
      };
      const isAllowedNow = () => Date.now() <= (window.__dshpmAllowScrollUntil || 0);

      const onGlobalClick = (e) => {
        const t = e.target;
        if (!t || typeof t.closest !== 'function') return;
        if (t.closest('[data-row-key^="session:"]')) { allowUntil(900); return; }
        const btn = t.closest('button');
        if (btn && !btn.closest('.dshpm-popover') && !btn.closest('[data-composer-seat]') && !btn.closest('form') && (btn.closest('[data-conversation-scroll]') || btn.closest('main'))) {
          const label = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''} ${btn.textContent || ''}`.trim();
          if (/bottom|latest|newest|down|tail|вниз|конец/i.test(label) || (label === '' && btn.querySelector('svg') && !btn.closest('article'))) {
            allowUntil(700);
            for (const el of restorers.keys()) pinnedAway.set(el, false);
          }
        }
      };

      const attachGuard = (el) => {
        if (!el || restorers.has(el) || el.getAttribute('data-dshv-scroll-guarded') === '1') return;
        const scrollTopDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
        if (!scrollTopDesc?.get || !scrollTopDesc?.set) return;
        const origGet = () => scrollTopDesc.get.call(el);
        const origSet = (v) => scrollTopDesc.set.call(el, v);
        const origScrollTo = typeof el.scrollTo === 'function' ? el.scrollTo.bind(el) : null;

        const shouldBlock = (nextTop) => {
          if (isAllowedNow() || !Number.isFinite(nextTop)) return false;
          const currentTop = origGet();
          const floor = Math.max(0, el.scrollHeight - el.clientHeight);
          if (!(nextTop > currentTop + 12 && (floor - nextTop) <= 120)) return false;
          return Boolean(pinnedAway.get(el)) || (floor - currentTop) > 40;
        };

        const onWheel = (ev) => {
          if (ev.deltaY < 0) pinnedAway.set(el, true);
          else if (ev.deltaY > 0 && Math.max(0, el.scrollHeight - el.clientHeight) - origGet() <= 28) pinnedAway.set(el, false);
        };
        const onScroll = () => {
          const dist = Math.max(0, el.scrollHeight - el.clientHeight) - origGet();
          if (dist > 48) pinnedAway.set(el, true);
          else if (dist <= 24) pinnedAway.set(el, false);
        };
        const onKeyDown = (ev) => {
          if (ev.key === 'ArrowUp' || ev.key === 'PageUp' || ev.key === 'Home') pinnedAway.set(el, true);
          else if (ev.key === 'End') { allowUntil(500); pinnedAway.set(el, false); }
        };

        try {
          Object.defineProperty(el, 'scrollTop', {
            configurable: true,
            get: () => origGet(),
            set: (val) => { if (!shouldBlock(Number(val))) origSet(val); },
          });
        } catch { return; }

        if (origScrollTo) {
          el.scrollTo = function guardedScrollTo(arg1, arg2) {
            const nextTop = arg1 && typeof arg1 === 'object' ? Number(arg1.top) : Number(arg2);
            const isSmooth = Boolean(arg1 && typeof arg1 === 'object' && arg1.behavior === 'smooth');
            if (shouldBlock(nextTop)) {
              if (isSmooth) queueMicrotask(() => { try { el.dispatchEvent(new Event('scrollend')); } catch {} });
              return;
            }
            return origScrollTo(arg1, arg2);
          };
        }
        el.addEventListener('wheel', onWheel, { passive: true });
        el.addEventListener('scroll', onScroll, { passive: true });
        el.addEventListener('keydown', onKeyDown, { passive: true });
        restorers.set(el, () => {
          el.removeEventListener('wheel', onWheel);
          el.removeEventListener('scroll', onScroll);
          el.removeEventListener('keydown', onKeyDown);
          try { delete el.scrollTop; } catch {}
          if (origScrollTo) { try { delete el.scrollTo; } catch {} }
        });
      };

      const scan = () => {
        rafId = null;
        if (disposed) return;
        for (const el of document.querySelectorAll('[data-conversation-scroll]')) attachGuard(el);
        for (const [el, restore] of [...restorers.entries()]) {
          if (!el.isConnected) { restore(); restorers.delete(el); }
        }
      };
      const schedule = () => {
        if (disposed || rafId !== null) return;
        rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(scan) : setTimeout(scan, 32);
      };
      document.addEventListener('click', onGlobalClick, true);
      let obs = null;
      if (typeof MutationObserver !== 'undefined' && document.body) {
        obs = new MutationObserver(schedule);
        obs.observe(document.body, { childList: true, subtree: true });
      }
      schedule();
      return () => {
        disposed = true;
        document.removeEventListener('click', onGlobalClick, true);
        if (obs) obs.disconnect();
        for (const r of restorers.values()) { try { r(); } catch {} }
        restorers.clear();
      };
    }

    function createHub() {
      let badges = {};
      let preferredNavigatorModel = null;
      let disposed = false;
      let es = null;
      let reconnectTimer = null;
      const listeners = new Set();

      const emit = () => listeners.forEach((fn) => { try { fn(); } catch {} });
      const fetchBadges = async () => {
        if (disposed) return;
        try {
          const data = await apiJson('/badges');
          badges = data.badges || {};
          preferredNavigatorModel = data.preferredNavigatorModel || null;
          emit();
        } catch {}
      };
      const connectSse = () => {
        if (disposed || typeof EventSource === 'undefined') return;
        try {
          es = new EventSource(`${API_BASE}/events`);
          es.onmessage = () => fetchBadges();
          es.onerror = () => {
            try { es.close(); } catch {}
            es = null;
            if (!disposed) { clearTimeout(reconnectTimer); reconnectTimer = setTimeout(connectSse, 4000); }
          };
        } catch {}
      };
      fetchBadges();
      connectSse();
      return {
        getBadges: () => badges,
        getPreferredNavigatorModel: () => preferredNavigatorModel,
        refresh: fetchBadges,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        dispose() {
          disposed = true;
          clearTimeout(reconnectTimer);
          try { es?.close(); } catch {}
          listeners.clear();
        },
      };
    }

    function Popover({ anchorRef, width = 340, onClose, children }) {
      const popRef = useRef(null);
      const [pos, setPos] = useState(null);
      const updatePos = useCallback(() => {
        const el = anchorRef?.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const vw = window.innerWidth || 1200;
        const vh = window.innerHeight || 800;
        const effWidth = Math.min(width, vw - 24);
        const alignRight = rect.left > vw * 0.45;
        const rawLeft = alignRight ? rect.right - effWidth : rect.left;
        const left = Math.max(12, Math.min(rawLeft, vw - effWidth - 12));
        const spaceBelow = vh - rect.bottom - 14;
        const spaceAbove = rect.top - 14;
        if (spaceBelow < 280 && spaceAbove > spaceBelow) {
          setPos({ left, bottom: Math.max(12, vh - rect.top + 6), width: effWidth, maxHeight: Math.min(500, spaceAbove) });
        } else {
          setPos({ left, top: Math.max(12, rect.bottom + 6), width: effWidth, maxHeight: Math.min(500, spaceBelow) });
        }
      }, [anchorRef, width]);

      useEffect(() => {
        updatePos();
        window.addEventListener('resize', updatePos);
        return () => window.removeEventListener('resize', updatePos);
      }, [updatePos]);

      useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        const onPointer = (e) => {
          if (popRef.current?.contains(e.target) || anchorRef?.current?.contains(e.target)) return;
          onClose();
        };
        document.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onPointer, true);
        return () => {
          document.removeEventListener('keydown', onKey);
          document.removeEventListener('pointerdown', onPointer, true);
        };
      }, [anchorRef, onClose]);

      if (!pos) return null;
      const node = h('div', {
        ref: popRef,
        className: 'dshpm-popover',
        role: 'dialog',
        style: {
          left: `${pos.left}px`,
          width: `${pos.width}px`,
          maxHeight: `${pos.maxHeight}px`,
          ...(pos.top !== undefined ? { top: `${pos.top}px` } : { bottom: `${pos.bottom}px` }),
        },
      }, children);
      return ReactDOM?.createPortal && document?.body ? ReactDOM.createPortal(node, document.body) : node;
    }

    function PairHeaderControl({ sessionId, hub }) {
      const btnRef = useRef(null);
      const [, setTick] = useState(0);
      const [isOpen, setIsOpen] = useState(false);
      const [state, setState] = useState(null);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState(null);
      const [cadenceDraft, setCadenceDraft] = useState(12);
      const [verdictLimit, setVerdictLimit] = useState(10);
      const cadenceTimerRef = useRef(null);

      const loadState = useCallback(async (limit = verdictLimit) => {
        if (!sessionId) return;
        try {
          const data = await apiJson(`/state?sessionId=${encodeURIComponent(sessionId)}&verdictLimit=${limit}`);
          setState(data);
          const srvCadence = Number(data?.copilot?.activeCharter?.cadenceSteps ?? data?.preferredCadenceSteps ?? data?.copilot?.preferredCadenceSteps);
          if (Number.isFinite(srvCadence) && srvCadence >= 1) setCadenceDraft(srvCadence);
        } catch (err) {
          setError(err.message);
        }
      }, [sessionId, verdictLimit]);

      useEffect(() => hub.subscribe(() => {
        setTick((n) => n + 1);
        if (isOpen) loadState(verdictLimit);
      }), [hub, isOpen, loadState, verdictLimit]);

      useEffect(() => {
        setVerdictLimit(10);
        if (isOpen) loadState(10);
      }, [sessionId, isOpen]);

      const badge = sessionId ? hub.getBadges()[sessionId] : null;
      const charter = state?.copilot?.activeCharter || null;
      const isActive = Boolean(charter || badge?.hasCharter);
      const driver = charter?.driverModel || badge?.driverModel || '';
      const nav = charter?.navigatorModel || badge?.navigatorModel || hub.getPreferredNavigatorModel() || '';
      const models = state?.models || [];
      const verdicts = state?.copilot?.recentVerdicts || [];
      const totalVerdicts = state?.copilot?.totalVerdicts ?? verdicts.length;

      const runAction = async (fn) => {
        setBusy(true);
        setError(null);
        try {
          await fn();
          await loadState(verdictLimit);
          hub.refresh();
        } catch (err) {
          setError(err?.message || String(err));
        } finally {
          setBusy(false);
        }
      };

      const commitCadence = useCallback((steps) => {
        const n = Math.max(4, Math.min(30, Math.round(Number(steps) || 12)));
        if (!isActive) {
          apiJson('/preferred-model', { method: 'POST', body: { cadenceSteps: n } }).catch(() => {});
        } else if (sessionId) {
          apiJson('/models', { method: 'POST', body: { sessionId, charterId: charter?.id, cadenceSteps: n } })
            .then(() => loadState(verdictLimit))
            .catch((err) => setError(err.message));
        }
      }, [isActive, sessionId, charter?.id, loadState, verdictLimit]);

      const handleCadenceInput = (e) => {
        const val = Number(e.target.value);
        setCadenceDraft(val);
        if (cadenceTimerRef.current) clearTimeout(cadenceTimerRef.current);
        cadenceTimerRef.current = setTimeout(() => {
          cadenceTimerRef.current = null;
          commitCadence(val);
        }, 220);
      };

      useEffect(() => () => {
        if (cadenceTimerRef.current) clearTimeout(cadenceTimerRef.current);
      }, []);

      const cadenceTag = cadenceDraft <= 8 ? 'Frequent' : cadenceDraft <= 16 ? 'Balanced' : 'Relaxed';
      const renderCadenceSlider = () => h('div', { className: 'dshpm-cadence-box' },
        h('div', { className: 'dshpm-cadence-head' },
          h('div', { className: 'dshpm-k' }, 'Check frequency'),
          h('span', { className: 'dshpm-time' }, `every ${cadenceDraft} steps · ${cadenceTag}`)
        ),
        h('input', {
          type: 'range',
          className: 'dshpm-range',
          min: 4,
          max: 30,
          step: 2,
          value: Math.max(4, Math.min(30, cadenceDraft)),
          title: 'How many Driver tool calls between automatic Navigator checks',
          onChange: handleCadenceInput,
        }),
        h('div', { className: 'dshpm-cadence-scale' },
          h('span', null, 'Frequent (4)'),
          h('span', null, 'Balanced (12)'),
          h('span', null, 'Relaxed (30)')
        )
      );

      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            ref: btnRef,
            type: 'button',
            className: 'dshpm-pill',
            'data-active': String(isActive),
            'data-open': String(isOpen),
            title: isActive ? `Pair Mode: ${driver} ↔ ${nav}` : 'Pair Mode (Driver ↔ Navigator)',
            onClick: () => setIsOpen((v) => !v),
          },
          h('span', null, '⇄'),
          h('span', { className: 'dshpm-label' }, isActive ? `${shortModel(driver)} ↔ ${shortModel(nav)}` : 'Pair'),
          isActive ? h('span', { className: 'dshpm-dot' }) : null
        ),
        isOpen
          ? h(
              Popover,
              { anchorRef: btnRef, width: 348, onClose: () => setIsOpen(false) },
              h(
                'div',
                { className: 'dshpm-head' },
                h('span', { className: 'dshpm-title' }, '⇄ Pair Mode'),
                h('button', {
                  type: 'button',
                  className: 'dshpm-switch',
                  'data-on': String(isActive),
                  disabled: busy || !sessionId,
                  title: isActive ? 'Disable Pair Mode' : 'Enable Pair Mode',
                  onClick: () => runAction(() => apiJson('/toggle', { method: 'POST', body: { sessionId, enabled: !isActive } })),
                })
              ),
              error
                ? h('div', { className: 'dshpm-notice' },
                    h('span', null, error),
                    h('button', { type: 'button', style: { background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }, onClick: () => setError(null) }, '×')
                  )
                : null,
              isActive && charter
                ? h(
                    React.Fragment,
                    null,
                    h(
                      'div',
                      { className: 'dshpm-pair-box' },
                      h('div', { style: { minWidth: 0 } }, h('div', { className: 'dshpm-k' }, 'Driver'), h('div', { className: 'dshpm-v', title: charter.driverModel }, shortModel(charter.driverModel))),
                      h('span', { style: { opacity: 0.6 } }, '⇄'),
                      h('div', { style: { minWidth: 0, textAlign: 'right' } }, h('div', { className: 'dshpm-k' }, 'Navigator'), h('div', { className: 'dshpm-v', title: charter.navigatorModel }, shortModel(charter.navigatorModel)))
                    ),
                    h(
                      'div',
                      { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                      h('button', { type: 'button', className: 'dshpm-btn', disabled: busy, onClick: () => runAction(() => apiJson('/swap', { method: 'POST', body: { sessionId } })) }, '⇄ Swap'),
                      h('button', { type: 'button', className: 'dshpm-btn', disabled: busy, onClick: () => runAction(() => apiJson('/review', { method: 'POST', body: { sessionId } })) }, busy ? 'Reviewing…' : 'Ask Navigator'),
                      h('button', { type: 'button', className: 'dshpm-btn', style: { marginLeft: 'auto' }, disabled: busy, onClick: () => runAction(() => apiJson('/close', { method: 'POST', body: { sessionId } })) }, 'Done')
                    ),
                    models.length > 0
                      ? h(
                          React.Fragment,
                          null,
                          h('div', null,
                            h('div', { className: 'dshpm-k', style: { marginBottom: 4 } }, 'Driver model (live)'),
                            h('select', {
                              className: 'dshpm-select',
                              value: charter.driverModel,
                              disabled: busy,
                              onChange: (e) => runAction(() => apiJson('/models', { method: 'POST', body: { sessionId, charterId: charter.id, driverModel: e.target.value } })),
                            }, models.map((m) => h('option', { key: m.key, value: m.key }, m.label)))
                          ),
                          h('div', null,
                            h('div', { className: 'dshpm-k', style: { marginBottom: 4 } }, 'Navigator model'),
                            h('select', {
                              className: 'dshpm-select',
                              value: charter.navigatorModel,
                              disabled: busy,
                              onChange: (e) => runAction(() => apiJson('/models', { method: 'POST', body: { sessionId, charterId: charter.id, navigatorModel: e.target.value } })),
                            }, models.map((m) => h('option', { key: m.key, value: m.key }, m.label)))
                          )
                        )
                      : null,
                    renderCadenceSlider(),
                    charter.goal
                      ? h('div', null,
                          h('hr', { className: 'dshpm-sep' }),
                          h('div', { className: 'dshpm-k', style: { marginBottom: 3 } }, 'Goal'),
                          h('div', { style: { fontSize: 11.5, opacity: 0.88, lineHeight: 1.4 } }, charter.goal)
                        )
                      : null,
                    charter.acceptanceCriteria?.length > 0
                      ? h('div', { className: 'dshpm-checklist' },
                          h('div', { className: 'dshpm-k' }, 'Charter Checklist'),
                          charter.acceptanceCriteria.map((c) => h('div', { key: c.id, className: `dshpm-check-item${c.verified ? ' done' : ''}` },
                            h('span', { className: 'dshpm-check-mark' }, c.verified ? '✓' : '○'),
                            h('span', null, c.text)
                          ))
                        )
                      : null,
                    verdicts.length > 0
                      ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5 } },
                          h('hr', { className: 'dshpm-sep' }),
                          h('div', { className: 'dshpm-k' }, `Recent Verdicts (${verdicts.length}${totalVerdicts > verdicts.length ? ` of ${totalVerdicts}` : ''})`),
                          verdicts.map((v) => {
                            const clickable = v.decision !== 'approve_continue';
                            return h('div', {
                              key: v.id,
                              className: `dshpm-verdict${clickable ? ' clickable' : ''}`,
                              title: clickable ? 'Click to jump to this Navigator message in Chat' : undefined,
                              onClick: clickable ? () => { if (jumpToVerdictInChat(v)) setIsOpen(false); } : undefined,
                            },
                              h('div', { className: 'dshpm-verdict-head' },
                                h('span', { className: `dshpm-vbadge ${v.decision}` }, v.decision),
                                h('span', { className: 'dshpm-time' }, `${formatLocalTime(v.at)}${clickable ? ' ↗' : ''}`)
                              ),
                              v.note ? h('div', { className: 'dshpm-note' }, v.note) : null
                            );
                          }),
                          totalVerdicts > verdicts.length
                            ? h('button', {
                                type: 'button',
                                className: 'dshpm-btn',
                                style: { justifyContent: 'center' },
                                disabled: busy,
                                onClick: () => {
                                  const next = verdictLimit + 10;
                                  setVerdictLimit(next);
                                  loadState(next);
                                },
                              }, `Show more (+${Math.min(10, totalVerdicts - verdicts.length)})`)
                            : null
                        )
                      : null
                  )
                : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
                    h('div', { style: { fontSize: 11.5, opacity: 0.78, lineHeight: 1.45 } },
                      'Enable Pair Mode so a second peer model silently watches this session, catches loops or drift, and steers directly in Chat.'
                    ),
                    models.length > 0
                      ? h('div', null,
                          h('div', { className: 'dshpm-k', style: { marginBottom: 4 } }, 'Preferred Navigator model'),
                          h('select', {
                            className: 'dshpm-select',
                            value: nav || models[0]?.key || '',
                            disabled: busy,
                            onChange: (e) => runAction(() => apiJson('/preferred-model', { method: 'POST', body: { navigatorModel: e.target.value } })),
                          }, models.map((m) => h('option', { key: m.key, value: m.key }, m.label)))
                        )
                      : null,
                    renderCadenceSlider()
                  )
            )
          : null
      );
    }

    function HeroPairButton({ sessionId, hub }) {
      const [, setTick] = useState(0);
      const [busy, setBusy] = useState(false);
      useEffect(() => hub.subscribe(() => setTick((n) => n + 1)), [hub]);
      const isActive = Boolean(sessionId && hub.getBadges()[sessionId]?.hasCharter);
      if (!sessionId) return null;
      return h('button', {
        type: 'button',
        className: 'dshpm-hero-btn',
        'data-active': String(isActive),
        disabled: busy,
        onClick: async () => {
          setBusy(true);
          try {
            await apiJson('/toggle', { method: 'POST', body: { sessionId, enabled: !isActive } });
            hub.refresh();
          } catch {} finally { setBusy(false); }
        },
      }, isActive ? '⇄ Pair Mode: ON' : '⇄ Pair Mode');
    }

    function SidebarPairTrailing({ sessionId, hub }) {
      const [, setTick] = useState(0);
      useEffect(() => hub.subscribe(() => setTick((n) => n + 1)), [hub]);
      const b = sessionId ? hub.getBadges()[sessionId] : null;
      if (!b?.hasCharter) return null;
      return h('span', {
        style: { fontSize: 11, color: '#38bdf8', fontWeight: 600 },
        title: `Pair Mode: ${b.driverModel} ↔ ${b.navigatorModel}`,
      }, '⇄');
    }

    return {
      name: 'dsh-plugin-pair-mode-client',
      inject: ['slots'],
      apply(ctx) {
        let styleEl = document.getElementById(STYLE_ID);
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = STYLE_ID;
          styleEl.textContent = CSS;
          document.head.appendChild(styleEl);
        }
        ctx.effect(() => () => {
          const el = document.getElementById(STYLE_ID);
          if (el?.parentNode) el.parentNode.removeChild(el);
        }, 'dsh-plugin-pair-mode: styles');

        const hub = createHub();
        ctx.effect(() => () => hub.dispose(), 'dsh-plugin-pair-mode: hub');
        ctx.effect(() => startChatSteerHighlighter(), 'dsh-plugin-pair-mode: chat highlighter');
        ctx.effect(() => startChatScrollGuard(), 'dsh-plugin-pair-mode: chat scroll guard');

        ctx.effect(() => ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'dsh-pair-mode-header-pill',
          order: -2,
          inject: (sessionId) => ({ sessionId, hub }),
        }, PairHeaderControl)), 'dsh-plugin-pair-mode: header pill');

        ctx.effect(() => ctx.slots.inject('conversation.hero.options', () => ctx.slots.register({
          name: 'conversation.hero.options',
          id: 'dsh-pair-mode-hero',
          order: 81,
          inject: (sessionId) => ({ sessionId, hub }),
        }, HeroPairButton)), 'dsh-plugin-pair-mode: hero option');

        ctx.effect(() => ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
          name: 'sidebar.session.row.trailing',
          id: 'dsh-pair-mode-row-trailing',
          order: 11,
          inject: () => ({ hub }),
        }, SidebarPairTrailing)), 'dsh-plugin-pair-mode: sidebar badge');
      },
    };
  },
});
