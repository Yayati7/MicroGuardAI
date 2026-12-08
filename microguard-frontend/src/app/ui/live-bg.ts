import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, viewChild } from '@angular/core';

type Pt = { x: number; y: number; vx: number; vy: number };

/**
 * Decorative canvas background.
 * network: drifting nodes, links and data packets (Home).
 * circuit: orthogonal traces carrying pulses (Login).
 * Draws one still frame under reduced motion and pauses while hidden or off screen.
 */
@Component({
  selector: 'mg-live-bg',
  host: { class: 'live-bg', 'aria-hidden': 'true' },
  template: '<canvas #c></canvas>',
})
export class LiveBackground {
  variant = input<'network' | 'circuit'>('network');
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => this.start());
  }

  private start() {
    const el = this.canvas().nativeElement;
    const ctx = el.getContext?.('2d');
    if (!ctx || typeof ResizeObserver === 'undefined' || !window.matchMedia) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const network = this.variant() === 'network';
    let w = 0, h = 0, frame = 0, last = 0, t = 0, visible = true;
    let nodes: Pt[] = [];
    let traces: { pts: number[][]; len: number; offset: number; speed: number; violet: boolean }[] = [];

    const build = () => {
      if (network) {
        const n = Math.min(80, Math.round((w * h) / 15000));
        nodes = Array.from({ length: n }, () => ({
          x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * 14, vy: (Math.random() - .5) * 14,
        }));
        return;
      }
      const step = 48;
      traces = Array.from({ length: Math.min(26, Math.round(w / 55)) }, (_, i) => {
        let x = Math.round((Math.random() * w) / step) * step;
        let y = Math.round((Math.random() * h) / step) * step;
        const pts = [[x, y]];
        let len = 0;
        for (let s = 0; s < 4; s++) {
          const d = (1 + Math.floor(Math.random() * 3)) * step * (Math.random() < .5 ? -1 : 1);
          if (s % 2 === i % 2) x += d; else y += d;
          pts.push([x, y]);
          len += Math.abs(d);
        }
        return { pts, len, offset: Math.random() * len, speed: 40 + Math.random() * 60, violet: i % 4 === 0 };
      });
    };

    const dot = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    const draw = (dt: number) => {
      t += dt;
      ctx.clearRect(0, 0, w, h);
      if (network) {
        for (const p of nodes) {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.x < 0 || p.x > w) p.vx *= -1;
          if (p.y < 0 || p.y > h) p.vy *= -1;
        }
        nodes.forEach((a, i) => {
          for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d > 150) continue;
            ctx.strokeStyle = `rgba(144, 151, 163, ${(1 - d / 150) * .22})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            if ((i * 7 + j) % 23 === 0) {
              const k = (t * .35 + i * .13) % 1;
              dot(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 1.8, '#6b7280');
            }
          }
          dot(a.x, a.y, i % 9 === 0 ? 2.6 : 1.4, i % 9 === 0 ? '#6b7280' : 'rgba(184, 189, 199, .55)');
        });
        return;
      }
      ctx.lineWidth = 1;
      for (const tr of traces) {
        const rgb = tr.violet ? '144, 151, 163' : '144, 151, 163';
        ctx.strokeStyle = `rgba(${rgb}, .13)`;
        ctx.beginPath();
        tr.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        for (const [x, y] of [tr.pts[0], tr.pts[tr.pts.length - 1]]) dot(x, y, 2.4, `rgba(${rgb}, .4)`);
        const head = (tr.offset + t * tr.speed) % tr.len;
        for (let tail = 0; tail < 9; tail++) {
          let rest = head - tail * 5;
          if (rest < 0) break;
          for (let i = 1; i < tr.pts.length; i++) {
            const [ax, ay] = tr.pts[i - 1], [bx, by] = tr.pts[i];
            const seg = Math.abs(bx - ax) + Math.abs(by - ay);
            if (rest <= seg) {
              dot(ax + ((bx - ax) * rest) / seg, ay + ((by - ay) * rest) / seg, 1.7, `rgba(${rgb}, ${.9 - tail * .1})`);
              break;
            }
            rest -= seg;
          }
        }
      }
    };

    const loop = (now: number) => {
      draw(Math.min(.05, (now - (last || now)) / 1000));
      last = now;
      frame = requestAnimationFrame(loop);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!still && visible && !document.hidden) frame = requestAnimationFrame(loop);
    };

    const resize = new ResizeObserver(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = el.clientWidth; h = el.clientHeight;
      el.width = w * dpr; el.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      draw(0);
    });
    resize.observe(el);
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); });
    seen.observe(el);
    document.addEventListener('visibilitychange', sync);

    this.destroy.onDestroy(() => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', sync);
    });
  }
}
