import React, { useCallback, useEffect, useRef, useState } from 'react';

const HIDE_DELAY_MS = 3000;
const MIN_THUMB_HEIGHT_PX = 36;

export const CustomScrollbar: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [isScrollable, setIsScrollable] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [thumbHeight, setThumbHeight] = useState(48);
  const [thumbTop, setThumbTop] = useState(0);

  const trackRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const isHoveredRef = useRef(false);
  const dragStartYRef = useRef(0);
  const dragStartScrollTopRef = useRef(0);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    if (isDraggingRef.current || isHoveredRef.current) return;
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, HIDE_DELAY_MS);
  }, [clearHideTimer]);

  const updateMetrics = useCallback(() => {
    const docEl = document.documentElement;
    const scrollHeight = docEl.scrollHeight;
    const clientHeight = window.innerHeight || docEl.clientHeight;
    const maxScroll = scrollHeight - clientHeight;

    if (maxScroll <= 4) {
      setIsScrollable(false);
      setVisible(false);
      clearHideTimer();
      return;
    }

    setIsScrollable(true);
    const trackHeight = trackRef.current?.clientHeight || Math.max(100, clientHeight - 24);
    const ratio = clientHeight / scrollHeight;
    const computedThumbHeight = Math.max(
      MIN_THUMB_HEIGHT_PX,
      Math.min(trackHeight * 0.85, Math.round(trackHeight * ratio))
    );
    const maxThumbTop = Math.max(1, trackHeight - computedThumbHeight);
    const scrollTop = window.scrollY || docEl.scrollTop || 0;
    const scrollProgress = Math.max(0, Math.min(1, scrollTop / maxScroll));

    setThumbHeight(computedThumbHeight);
    setThumbTop(Math.round(scrollProgress * maxThumbTop));
  }, [clearHideTimer]);

  useEffect(() => {
    updateMetrics();

    const handleScroll = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(() => {
        updateMetrics();
        const maxScroll =
          document.documentElement.scrollHeight -
          (window.innerHeight || document.documentElement.clientHeight);
        if (maxScroll > 4) {
          setVisible(true);
          scheduleHide();
        }
      });
    };

    const handleResize = () => {
      updateMetrics();
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      resizeObserver = new ResizeObserver(() => {
        updateMetrics();
      });
      resizeObserver.observe(document.body);
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      clearHideTimer();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [updateMetrics, scheduleHide, clearHideTimer]);

  useEffect(() => {
    if (isScrollable) {
      updateMetrics();
    }
  }, [isScrollable, updateMetrics]);

  useEffect(() => {
    isDraggingRef.current = isDragging;
    if (!isDragging && visible) {
      scheduleHide();
    }
  }, [isDragging, visible, scheduleHide]);

  useEffect(() => {
    isHoveredRef.current = isHovered;
    if (isHovered) {
      clearHideTimer();
    } else if (visible && !isDraggingRef.current) {
      scheduleHide();
    }
  }, [isHovered, visible, clearHideTimer, scheduleHide]);

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: PointerEvent) => {
      const trackEl = trackRef.current;
      if (!trackEl) return;
      const docEl = document.documentElement;
      const maxScroll =
        docEl.scrollHeight - (window.innerHeight || docEl.clientHeight);
      const maxThumbTop = Math.max(1, trackEl.clientHeight - thumbHeight);
      if (maxScroll <= 0) return;

      const deltaY = e.clientY - dragStartYRef.current;
      const scrollDelta = (deltaY / maxThumbTop) * maxScroll;
      const nextScrollTop = Math.max(
        0,
        Math.min(maxScroll, dragStartScrollTopRef.current + scrollDelta)
      );
      window.scrollTo({
        top: nextScrollTop,
        behavior: 'instant' as ScrollBehavior,
      });
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging, thumbHeight]);

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    clearHideTimer();
    setVisible(true);
    setIsDragging(true);
    dragStartYRef.current = e.clientY;
    dragStartScrollTopRef.current =
      window.scrollY || document.documentElement.scrollTop || 0;
  };

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const trackEl = trackRef.current;
    if (!trackEl || e.target !== trackEl) return;
    const rect = trackEl.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const maxThumbTop = Math.max(1, rect.height - thumbHeight);
    const targetRatio = Math.max(
      0,
      Math.min(1, (clickY - thumbHeight / 2) / maxThumbTop)
    );
    const maxScroll =
      document.documentElement.scrollHeight -
      (window.innerHeight || document.documentElement.clientHeight);
    if (maxScroll > 0) {
      window.scrollTo({
        top: targetRatio * maxScroll,
        behavior: 'smooth',
      });
    }
  };

  if (!isScrollable) return null;

  return (
    <div
      ref={trackRef}
      onClick={handleTrackClick}
      onMouseEnter={() => {
        setIsHovered(true);
        setVisible(true);
      }}
      onMouseLeave={() => setIsHovered(false)}
      aria-hidden="true"
      className={`fixed top-3 bottom-3 right-1.5 z-50 w-3 flex justify-end transition-all duration-300 ease-out ${
        visible || isDragging
          ? 'opacity-100 translate-x-0 pointer-events-auto'
          : 'opacity-0 translate-x-4 pointer-events-none'
      }`}
    >
      <div
        onPointerDown={handleThumbPointerDown}
        style={{
          height: `${thumbHeight}px`,
          transform: `translateY(${thumbTop}px)`,
        }}
        className={`rounded-full transition-[width,background-color,box-shadow] duration-150 cursor-grab active:cursor-grabbing ${
          isDragging
            ? 'w-2.5 bg-emerald-600 shadow-md ring-2 ring-emerald-300/60'
            : isHovered
            ? 'w-2.5 bg-emerald-600/90 shadow-sm'
            : 'w-1.5 bg-emerald-600/75 shadow-xs'
        }`}
      />
    </div>
  );
};
