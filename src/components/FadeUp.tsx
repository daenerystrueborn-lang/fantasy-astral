import React, { useEffect, useRef, useState } from 'react';
import { computeFadeUpDelayMs, isWithinInitialFold } from '../engine/motion';

interface FadeUpProps {
  children: React.ReactNode;
  index?: number;
  stepMs?: number;
  maxDelayMs?: number;
  immediate?: boolean;
  as?: 'div' | 'section';
  className?: string;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  style?: React.CSSProperties;
}

export function FadeUp({
  children,
  index = 0,
  stepMs = 24,
  maxDelayMs = 120,
  immediate = false,
  as = 'div',
  className = '',
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  style,
}: FadeUpProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(immediate);
  const delayMs = computeFadeUpDelayMs(index, stepMs, maxDelayMs);

  useEffect(() => {
    if (immediate || visible) return;
    const node = ref.current;
    if (!node) {
      setVisible(true);
      return;
    }

    const rect = node.getBoundingClientRect();
    if (isWithinInitialFold(rect.top, window.innerHeight || 900, 1.5)) {
      setVisible(true);
      return;
    }

    let revealed = false;
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      setVisible(true);
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries, obs) => {
              for (const entry of entries) {
                if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight + 160) {
                  reveal();
                  obs.disconnect();
                  break;
                }
              }
            },
            { threshold: 0.01, rootMargin: '0px 0px 160px 0px' }
          )
        : null;

    observer?.observe(node);
    // Guarantee content never remains invisible after fast programmatic jumps or initial settle
    const fallbackTimer = window.setTimeout(reveal, 160 + delayMs);

    return () => {
      observer?.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, [delayMs, immediate, visible]);

  const Tag = as;

  if (immediate) {
    return (
      <Tag
        id={id}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={`fade-up-mount ${className}`}
        style={{
          ...style,
          ['--fade-delay' as string]: `${delayMs}ms`,
        }}
      >
        {children}
      </Tag>
    );
  }

  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement>}
      id={id}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`fade-up-reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{
        ...style,
        ['--fade-delay' as string]: `${delayMs}ms`,
      }}
    >
      {children}
    </Tag>
  );
}
