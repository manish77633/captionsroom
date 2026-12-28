'use client';

import { useEffect, useRef } from 'react';

export function LandingWave() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false;
    let cancelStart = () => {};
    let cleanup = () => {};

    async function mount(container: HTMLDivElement) {
      const { BufferAttribute, BufferGeometry, OrthographicCamera, Points, PointsMaterial, Scene, WebGLRenderer } = await import('three');
      if (disposed || reduced.matches) return;
      let renderer: InstanceType<typeof WebGLRenderer>;
      try {
        renderer = new WebGLRenderer({ alpha: true, antialias: true });
      } catch {
        return;
      }
      const scene = new Scene();
      const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 10);
      camera.position.z = 3;
      const geometry = new BufferGeometry();
      const points = new Float32Array(1200 * 3);
      const positions = new BufferAttribute(points, 3);
      geometry.setAttribute('position', positions);
      const material = new PointsMaterial({ color: 0x6494ff, size: 2, sizeAttenuation: false, transparent: true, opacity: .42 });
      scene.add(new Points(geometry, material));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      container.append(renderer.domElement);
      let frame = 0;
      let inView = false;
      let lastPaint = 0;

      const resize = new ResizeObserver(() => {
        renderer.setSize(container.clientWidth, container.clientHeight, false);
      });
      resize.observe(container);

      const draw = (now: number) => {
        frame = requestAnimationFrame(draw);
        if (now - lastPaint < 32) return;
        lastPaint = now;
        for (let index = 0; index < 1200; index++) {
          const x = (index % 120) / 119 * 2 - 1;
          const row = Math.floor(index / 120) - 4.5;
          const envelope = .12 + .33 * Math.sin(x * 8) ** 2;
          const wave = Math.sin(x * 19 - now * .0012 + row * .18);
          positions.setXYZ(index, x, wave * envelope + row * .048 - .07, 0);
        }
        positions.needsUpdate = true;
        renderer.render(scene, camera);
      };
      const sync = () => {
        cancelAnimationFrame(frame);
        if (inView && !document.hidden && !reduced.matches) frame = requestAnimationFrame(draw);
        else renderer.clear();
      };
      const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); });
      observer.observe(container);
      document.addEventListener('visibilitychange', sync);
      reduced.addEventListener('change', sync);
      cleanup = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        resize.disconnect();
        document.removeEventListener('visibilitychange', sync);
        reduced.removeEventListener('change', sync);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    }
    const start = () => {
      if (reduced.matches) return;
      const begin = () => {
        if (!disposed && !reduced.matches) void mount(element).catch(() => {});
      };
      if (typeof window.requestIdleCallback === 'function') {
        const idle = window.requestIdleCallback(begin, { timeout: 1800 });
        cancelStart = () => window.cancelIdleCallback(idle);
      } else {
        const timeout = window.setTimeout(begin, 300);
        cancelStart = () => window.clearTimeout(timeout);
      }
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => {
      disposed = true;
      window.removeEventListener('load', start);
      cancelStart();
      cleanup();
    };
  }, []);

  return <div ref={host} aria-hidden="true"/>;
}
