// useActiveReadingTimer.js
import { useEffect, useRef, useState, useCallback } from 'react';

const IDLE_TIMEOUT_MS = 90_000;   // 90 seconds (matches ChallengePanel.jsx)
const HEARTBEAT_INTERVAL_SEC = 15; // Sync every 15 active seconds

export function useActiveReadingTimer({ bookId, enabled, onHeartbeat }) {
  const [isVisible, setIsVisible] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );
  const [isIdle, setIsIdle] = useState(false);
  const [idleRemaining, setIdleRemaining] = useState(Math.floor(IDLE_TIMEOUT_MS / 1000));

  const lastInteractionRef = useRef(Date.now());
  const pendingActiveSecRef = useRef(0);
  const onHeartbeatRef = useRef(onHeartbeat);
  onHeartbeatRef.current = onHeartbeat;

  const markInteraction = useCallback(() => {
    lastInteractionRef.current = Date.now();
    setIsIdle(false);
    setIdleRemaining(Math.floor(IDLE_TIMEOUT_MS / 1000));
  }, []);

  const flushHeartbeat = useCallback(
    async (targetBookId) => {
      const deltaSec = pendingActiveSecRef.current;
      if (!targetBookId || deltaSec <= 0) return;
      pendingActiveSecRef.current = 0;
      try {
        await onHeartbeatRef.current({
          bookId: targetBookId,
          deltaSec,
          isVisible: true,
          isIdle: false,
        });
      } catch {
        // Re-queue on transient network error
        pendingActiveSecRef.current += deltaSec;
      }
    },
    []
  );

  // Listen to visibility, focus, and user interaction events
  useEffect(() => {
    if (!enabled || !bookId) return;

    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible';
      setIsVisible(visible);
      if (!visible) {
        flushHeartbeat(bookId);
      } else {
        markInteraction();
      }
    };

    const handleBlur = () => {
      setIsVisible(false);
      flushHeartbeat(bookId);
    };

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        setIsVisible(true);
        markInteraction();
      }
    };

    const events = ['scroll', 'wheel', 'click', 'keydown', 'touchstart', 'pointerdown'];
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    events.forEach((ev) => window.addEventListener(ev, markInteraction, { passive: true, capture: true }));

    return () => {
      flushHeartbeat(bookId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      events.forEach((ev) => window.removeEventListener(ev, markInteraction, { capture: true }));
    };
  }, [enabled, bookId, markInteraction, flushHeartbeat]);

  // 1-second tick: count ONLY when visible AND not idle
  useEffect(() => {
    if (!enabled || !bookId) return;
    markInteraction();

    const timer = setInterval(() => {
      const tabVisible = document.visibilityState === 'visible' && document.hasFocus();
      const elapsedSinceAction = Date.now() - lastInteractionRef.current;
      const remaining = Math.max(0, Math.ceil((IDLE_TIMEOUT_MS - elapsedSinceAction) / 1000));
      const nowIdle = elapsedSinceAction >= IDLE_TIMEOUT_MS;

      setIsVisible(tabVisible);
      setIdleRemaining(remaining);
      setIsIdle(nowIdle);

      if (tabVisible && !nowIdle) {
        pendingActiveSecRef.current += 1;
        if (pendingActiveSecRef.current >= HEARTBEAT_INTERVAL_SEC) {
          flushHeartbeat(bookId);
        }
      } else if (pendingActiveSecRef.current > 0) {
        // Immediately flush accrued active seconds the moment user pauses or goes idle
        flushHeartbeat(bookId);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [enabled, bookId, markInteraction, flushHeartbeat]);

  const isTracking = Boolean(enabled && bookId && isVisible && !isIdle);

  return {
    isTracking,
    isIdle,
    idleRemaining,
    notifyPageChange: markInteraction, // Call inside your PDF/ePub page change handler
  };
}
