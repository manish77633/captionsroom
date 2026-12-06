'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export function HeroCanvas() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer | undefined;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1), 0.1, 100);
    camera.position.set(0, 1.3, 6.2);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.domElement.className = 'cr-hero-webgl';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const cols = 46;
    const rows = 20;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const lime = new THREE.Color('#dcfa7b');
    const emerald = new THREE.Color('#48a680');
    const indigo = new THREE.Color('#5850ec');
    const scratchColor = new THREE.Color();

    let index = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1);
        const v = r / (rows - 1);
        positions[index * 3] = (u - 0.5) * 14;
        positions[index * 3 + 1] = 0;
        positions[index * 3 + 2] = (v - 0.5) * 6;

        if (u < 0.45) scratchColor.lerpColors(indigo, emerald, u / 0.45);
        else scratchColor.lerpColors(emerald, lime, (u - 0.45) / 0.55);

        colors[index * 3] = scratchColor.r;
        colors[index * 3 + 1] = scratchColor.g;
        colors[index * 3 + 2] = scratchColor.b;
        index++;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.rotation.x = -0.22;
    scene.add(points);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!host || !renderer) return;
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(host);

    const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const renderFrame = (t: number) => {
      let ptr = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = attr.getX(ptr);
          const z = attr.getZ(ptr);
          const wave = Math.sin(x * 0.65 + t * 1.15) * 0.34 + Math.cos(z * 1.1 + t * 0.85) * 0.22;
          attr.setY(ptr, wave - 0.65);
          ptr++;
        }
      }
      attr.needsUpdate = true;
      points.rotation.y += ((pointerX * 0.14) - points.rotation.y) * 0.04;
      points.rotation.x += ((-0.22 + pointerY * 0.06) - points.rotation.x) * 0.04;
      renderer!.render(scene, camera);
    };

    let rafId = 0;
    if (reducedMotion) {
      renderFrame(0.6);
    } else {
      const start = performance.now();
      const tick = (now: number) => {
        renderFrame((now - start) / 1000);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={hostRef} className="cr-hero-canvas-wrap" aria-hidden="true" />;
}

