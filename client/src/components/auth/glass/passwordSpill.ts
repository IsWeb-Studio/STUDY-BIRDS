/**
 * A refused password: the box comes off its hook, tips over and throws the dots out,
 * they bounce on whatever is below and fall away, then the box swings back empty.
 *
 *   spillPassword({ box, input, stage, floor, count })
 *     box    the element that tips (wrapper of the input)
 *     stage  positioned ancestor the dots are drawn in (the form)
 *     floor  element the dots bounce on (the submit button)
 *     count  length of the refused password. Read it before the field is emptied.
 *   Resolves when the box is level again. The caller empties the field and shows the message at once,
 *   so nothing the visitor needs waits for the animation.
 */
type Spill = { box: HTMLElement; input: HTMLInputElement; stage: HTMLElement; floor: HTMLElement; count: number };

export function spillPassword({ box, input, stage, floor, count }: Spill): Promise<void> {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  const rtl = getComputedStyle(input).direction === "rtl", way = rtl ? -1 : 1, style = getComputedStyle(input), pen = document.createElement("canvas").getContext("2d");
  if (!pen) return Promise.resolve();
  pen.font = `${style.fontSize} ${style.fontFamily}`;
  const gap = Math.max(7, pen.measureText("•").width + (parseFloat(style.letterSpacing) || 0)), size = Math.max(6, gap * 0.72), W = box.offsetWidth, H = box.offsetHeight, pad = parseFloat(rtl ? style.paddingRight : style.paddingLeft) || 16;
  const at = (el: HTMLElement) => { const a = el.getBoundingClientRect(), b = stage.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; };
  const place = at(box), ground = at(floor), hook = { x: rtl ? place.x + W : place.x, y: place.y }, bottom = stage.offsetHeight + 160;
  const dots = Array.from({ length: Math.min(count, Math.floor((W - pad * 2) / gap)) }, (_, i) => { const e = document.createElement("i"); e.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;border-radius:50%;background:${style.color};pointer-events:none;z-index:5;opacity:0;will-change:transform`; stage.append(e); return { e, s: pad + gap * (i + 0.5), v: 0, h: H / 2, free: false, x: 0, y: 0, vx: 0, vy: 0, hits: 0, fade: 1 }; });
  box.style.transformOrigin = rtl ? "100% 0" : "0 0"; box.style.zIndex = "4";
  return new Promise<void>((done) => {
    let t = 0, last = performance.now(), turn = 0, speed = 0, settled = false;
    const step = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
      for (let k = 0; k < 4; k++) {
        const d = dt / 4; t += d; const goal = t < 0.11 ? -0.05 : t < 0.98 ? 0.3 : 0; speed += (-(t < 0.98 ? 210 : 150) * (turn - goal) - (t < 0.98 ? 13 : 9) * speed) * d; turn += speed * d;
        for (const p of dots) {
          if (!p.free) {
            p.h += (H - size / 2 - 5 - p.h) * Math.min(1, d * 16); if (t > 0.13) p.v += 5600 * Math.sin(Math.max(0, turn)) * d; p.s += p.v * d;
            const c = Math.cos(turn), s = Math.sin(turn); p.x = hook.x + way * (p.s * c - p.h * s); p.y = hook.y + p.s * s + p.h * c;
            if (p.s > W - 3) { p.free = true; p.vx = way * Math.min(p.v * c * 0.8, stage.offsetWidth * 0.42) + (Math.random() - 0.5) * 70; p.vy = p.v * s * 0.5 - 60 - Math.random() * 150; }
          } else {
            p.vy += 2100 * d; p.x += p.vx * d; p.y += p.vy * d;
            if (p.vy > 0 && p.hits < 3 && p.y > ground.y - size / 2 && p.y < ground.y + 16 && p.x > ground.x - 4 && p.x < ground.x + ground.w + 4) { p.y = ground.y - size / 2; p.vy *= -(0.42 + Math.random() * 0.16); p.vx = p.vx * 0.75 + way * 45; p.hits++; }
            if (t > 1.15 || p.y > bottom - 120) p.fade = Math.max(0, p.fade - d * 2.6);
          }
        }
      }
      box.style.transform = `rotate(${way * turn}rad)`;
      for (const p of dots) { p.e.style.transform = `translate(${p.x - size / 2}px, ${p.y - size / 2}px)`; p.e.style.opacity = String(p.fade); }
      if (!settled && t > 1.5 && Math.abs(turn) < 0.002 && Math.abs(speed) < 0.03) { settled = true; box.style.transform = box.style.zIndex = box.style.transformOrigin = ""; done(); }
      if (settled && dots.every((p) => !p.fade)) return dots.forEach((p) => p.e.remove());
      if (t < 5) requestAnimationFrame(step); else { dots.forEach((p) => p.e.remove()); box.style.transform = ""; done(); }
    };
    requestAnimationFrame(step);
  });
}
