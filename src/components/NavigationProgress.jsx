/**
 * NavigationProgress — thin top progress bar on page transitions
 *
 * FIX: The original used useNavigation() from react-router-dom which
 * requires a data router (createBrowserRouter). We use BrowserRouter,
 * so instead we track navigation via useLocation() which works with
 * any router type.
 */

import { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export default function NavigationProgress() {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [width,   setWidth]   = useState(0);
  const timerRef  = useRef(null);
  const frameRef  = useRef(null);
  const prevPath  = useRef(location.pathname);

  useEffect(() => {
    // Only animate when the path actually changes
    if (location.pathname === prevPath.current) return;
    prevPath.current = location.pathname;

    // Clear any in-progress animation
    clearTimeout(timerRef.current);
    cancelAnimationFrame(frameRef.current);

    // Start: show bar at 0 → animate to 80%
    setVisible(true);
    setWidth(0);

    frameRef.current = requestAnimationFrame(() => {
      setWidth(80);
      // Complete: after a short delay jump to 100% then hide
      timerRef.current = setTimeout(() => {
        setWidth(100);
        timerRef.current = setTimeout(() => {
          setVisible(false);
          setWidth(0);
        }, 300);
      }, 200);
    });

    return () => {
      clearTimeout(timerRef.current);
      cancelAnimationFrame(frameRef.current);
    };
  }, [location.pathname]);

  if (!visible) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0, left: 0, right: 0,
      height: 3,
      zIndex: 9999,
      pointerEvents: 'none',
    }}>
      <div style={{
        height: '100%',
        width: `${width}%`,
        background: 'linear-gradient(90deg, var(--accent), var(--accent2, var(--accent)))',
        borderRadius: '0 2px 2px 0',
        boxShadow: '0 0 8px var(--accent)',
        transition: width === 100
          ? 'width 0.25s ease-out, opacity 0.3s ease 0.25s'
          : 'width 1.5s cubic-bezier(0.1, 0.4, 0.3, 1)',
        opacity: width === 100 ? 0 : 1,
      }} />
    </div>
  );
}
