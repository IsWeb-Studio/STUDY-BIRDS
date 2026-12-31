import { useCallback, useEffect, useRef } from "react";

export type FoggedGlassHandle = {
  /** Wipe target between 0 (fully fogged) and 1 (fully clear). */
  setReveal: (value: number) => void;
  /** Re-fog the whole pane, used when a password is rejected. */
  refog: (durationMs?: number) => void;
  /** Clear the pane completely, used on a successful sign-in. */
  clear: (durationMs?: number) => void;
};

type FoggedGlassProps = {
  /** Desktop image; the mobile variant is used under 768px. */
  src: string;
  mobileSrc: string;
  /** Side of the pane the automatic wipes favour, opposite the form. */
  wipeSide: "left" | "right";
  reduceMotion: boolean;
  onReady?: (handle: FoggedGlassHandle) => void;
};

type Droplet = { x: number; y: number; r: number };

const DESKTOP_DROPLETS = 250;
const MOBILE_DROPLETS = 120;
const MAX_DPR = 2;
/** The blur is produced by downscaling to this width and scaling back up. */
const FOG_SAMPLE_WIDTH = 40;

type WipeStroke = { points: { x: number; y: number }[]; width: number };

/**
 * Hand-drawn looking wipe: a few overlapping curved strokes, revealed progressively.
 * Coordinates are normalised (0..1) so they survive a resize.
 */
const buildStrokes = (wipeSide: "left" | "right"): WipeStroke[] => {
  const flip = wipeSide === "left" ? 0 : 1;
  const at = (x: number) => (flip ? 1 - x : x);

  return [
    {
      width: 0.17,
      points: [
        { x: at(0.04), y: 0.46 },
        { x: at(0.2), y: 0.34 },
        { x: at(0.4), y: 0.33 },
        { x: at(0.56), y: 0.42 },
      ],
    },
    {
      width: 0.2,
      points: [
        { x: at(0.52), y: 0.5 },
        { x: at(0.34), y: 0.58 },
        { x: at(0.16), y: 0.6 },
        { x: at(0.02), y: 0.55 },
      ],
    },
    {
      width: 0.18,
      points: [
        { x: at(0.06), y: 0.68 },
        { x: at(0.24), y: 0.74 },
        { x: at(0.44), y: 0.73 },
        { x: at(0.58), y: 0.66 },
      ],
    },
  ];
};

export const FoggedGlass = ({ src, mobileSrc, wipeSide, reduceMotion, onReady }: FoggedGlassProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fogLayerRef = useRef<HTMLCanvasElement | null>(null);
  const maskLayerRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dropletsRef = useRef<Droplet[]>([]);
  const strokesRef = useRef<WipeStroke[]>(buildStrokes(wipeSide));

  const revealRef = useRef(0);
  const targetRevealRef = useRef(0);
  const manualStrokesRef = useRef<{ x: number; y: number; r: number }[]>([]);
  const frameRef = useRef<number | null>(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

  /** Redraws the mask from the current reveal amount, then composites the pane. */
  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const fogLayer = fogLayerRef.current;
    const maskLayer = maskLayerRef.current;

    if (!canvas || !fogLayer || !maskLayer) {
      return;
    }

    const { width, height } = sizeRef.current;
    if (!width || !height) {
      return;
    }

    const maskCtx = maskLayer.getContext("2d");
    const ctx = canvas.getContext("2d");
    if (!maskCtx || !ctx) {
      return;
    }

    // --- mask: where the glass has been wiped ---
    maskCtx.clearRect(0, 0, width, height);
    maskCtx.lineCap = "round";
    maskCtx.lineJoin = "round";

    const reveal = revealRef.current;
    const strokes = strokesRef.current;
    const totalLength = strokes.length;

    strokes.forEach((stroke, index) => {
      const strokeStart = index / totalLength;
      const strokeProgress = Math.min(1, Math.max(0, (reveal - strokeStart) * totalLength));

      if (strokeProgress <= 0) {
        return;
      }

      const visiblePoints = Math.max(2, Math.ceil(stroke.points.length * strokeProgress));
      const points = stroke.points.slice(0, visiblePoints);
      const lineWidth = stroke.width * Math.min(width, height) * 2;

      // Soft brush: a wide feathered pass under a solid core.
      maskCtx.strokeStyle = "rgba(0,0,0,0.55)";
      maskCtx.lineWidth = lineWidth * 1.35;
      maskCtx.filter = `blur(${Math.round(lineWidth * 0.3)}px)`;
      maskCtx.beginPath();
      points.forEach((point, pointIndex) => {
        const x = point.x * width;
        const y = point.y * height;
        if (pointIndex === 0) {
          maskCtx.moveTo(x, y);
        } else {
          maskCtx.lineTo(x, y);
        }
      });
      maskCtx.stroke();

      maskCtx.filter = "none";
      maskCtx.strokeStyle = "rgba(0,0,0,1)";
      maskCtx.lineWidth = lineWidth;
      maskCtx.beginPath();
      points.forEach((point, pointIndex) => {
        const x = point.x * width;
        const y = point.y * height;
        if (pointIndex === 0) {
          maskCtx.moveTo(x, y);
        } else {
          maskCtx.lineTo(x, y);
        }
      });
      maskCtx.stroke();
    });

    // Strokes the visitor drew with a finger or the mouse.
    manualStrokesRef.current.forEach((dot) => {
      const gradient = maskCtx.createRadialGradient(dot.x, dot.y, dot.r * 0.3, dot.x, dot.y, dot.r);
      gradient.addColorStop(0, "rgba(0,0,0,1)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      maskCtx.fillStyle = gradient;
      maskCtx.beginPath();
      maskCtx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      maskCtx.fill();
    });

    // --- composite: fog with the wiped area punched out ---
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(fogLayer, 0, 0, width, height);
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(maskLayer, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }, []);

  /** Eases the current reveal towards its target, stopping as soon as it settles. */
  const tick = useCallback(() => {
    frameRef.current = null;
    const difference = targetRevealRef.current - revealRef.current;

    if (Math.abs(difference) < 0.002) {
      revealRef.current = targetRevealRef.current;
      paint();
      return;
    }

    revealRef.current += difference * 0.12;
    paint();
    frameRef.current = requestAnimationFrame(tick);
  }, [paint]);

  const requestTick = useCallback(() => {
    if (frameRef.current === null && typeof document !== "undefined" && !document.hidden) {
      frameRef.current = requestAnimationFrame(tick);
    }
  }, [tick]);

  /** Rebuilds the static fog layer; only needed on mount and on resize. */
  const buildFog = useCallback(() => {
    const canvas = canvasRef.current;
    const image = imageRef.current;

    if (!canvas || !image || !image.complete || !image.naturalWidth) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);

    if (!width || !height) {
      return;
    }

    sizeRef.current = { width, height, dpr };
    canvas.width = width;
    canvas.height = height;

    const fogLayer = fogLayerRef.current || document.createElement("canvas");
    const maskLayer = maskLayerRef.current || document.createElement("canvas");
    fogLayerRef.current = fogLayer;
    maskLayerRef.current = maskLayer;
    fogLayer.width = width;
    fogLayer.height = height;
    maskLayer.width = width;
    maskLayer.height = height;

    const fogCtx = fogLayer.getContext("2d");
    if (!fogCtx) {
      return;
    }

    // Cheap heavy blur: downscale hard, then scale back up with smoothing.
    const sampleWidth = FOG_SAMPLE_WIDTH;
    const sampleHeight = Math.max(1, Math.round((sampleWidth * height) / width));
    const sample = document.createElement("canvas");
    sample.width = sampleWidth;
    sample.height = sampleHeight;
    const sampleCtx = sample.getContext("2d");

    if (sampleCtx) {
      // Cover-fit the photo into the sample canvas.
      const imageRatio = image.naturalWidth / image.naturalHeight;
      const sampleRatio = sampleWidth / sampleHeight;
      let drawWidth = sampleWidth;
      let drawHeight = sampleHeight;

      if (imageRatio > sampleRatio) {
        drawWidth = sampleHeight * imageRatio;
      } else {
        drawHeight = sampleWidth / imageRatio;
      }

      sampleCtx.drawImage(
        image,
        (sampleWidth - drawWidth) / 2,
        (sampleHeight - drawHeight) / 2,
        drawWidth,
        drawHeight
      );
    }

    fogCtx.clearRect(0, 0, width, height);
    fogCtx.imageSmoothingEnabled = true;
    fogCtx.imageSmoothingQuality = "high";
    fogCtx.drawImage(sample, 0, 0, width, height);

    // Warm white haze over the blur. Two passes: the glass has to read as opaque
    // enough that the wiped area is what reveals the photo.
    fogCtx.fillStyle = "rgba(252, 250, 247, 0.55)";
    fogCtx.fillRect(0, 0, width, height);
    fogCtx.fillStyle = "rgba(246, 247, 249, 0.52)";
    fogCtx.fillRect(0, 0, width, height);

    // Very light grain.
    fogCtx.globalAlpha = 0.05;
    for (let index = 0; index < (width * height) / 2200; index += 1) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      fogCtx.fillStyle = Math.random() > 0.5 ? "#ffffff" : "#c9ccd1";
      fogCtx.fillRect(x, y, dpr, dpr);
    }
    fogCtx.globalAlpha = 1;

    // Droplets: the scene re-imaged, flipped and shrunk, plus a small highlight.
    if (!dropletsRef.current.length) {
      const count = rect.width < 768 ? MOBILE_DROPLETS : DESKTOP_DROPLETS;
      dropletsRef.current = Array.from({ length: count }, () => ({
        x: Math.random(),
        y: Math.random(),
        // Mostly small, a few larger ones.
        r: Math.random() ** 3 * 0.008 + 0.0012,
      }));
    }

    dropletsRef.current.forEach((droplet) => {
      const x = droplet.x * width;
      const y = droplet.y * height;
      const radius = droplet.r * Math.min(width, height) + dpr;

      fogCtx.save();
      fogCtx.beginPath();
      fogCtx.arc(x, y, radius, 0, Math.PI * 2);
      fogCtx.clip();
      fogCtx.translate(x, y);
      fogCtx.scale(1, -1);
      fogCtx.globalAlpha = 0.6;
      fogCtx.drawImage(sample, -radius * 1.6, -radius * 1.6, radius * 3.2, radius * 3.2);
      fogCtx.restore();

      fogCtx.globalAlpha = 0.4;
      fogCtx.fillStyle = "rgba(255,255,255,0.9)";
      fogCtx.beginPath();
      fogCtx.arc(x - radius * 0.3, y - radius * 0.34, Math.max(dpr * 0.5, radius * 0.22), 0, Math.PI * 2);
      fogCtx.fill();
      fogCtx.globalAlpha = 1;
    });

    paint();
  }, [paint]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const image = new Image();
    image.decoding = "async";
    image.src = window.matchMedia("(max-width: 767px)").matches ? mobileSrc : src;
    imageRef.current = image;

    const handleLoad = () => {
      buildFog();

      if (reduceMotion) {
        revealRef.current = 1;
        targetRevealRef.current = 1;
        paint();
        return;
      }

      // Opening wipe.
      targetRevealRef.current = 0.33;
      requestTick();
    };

    if (image.complete && image.naturalWidth) {
      handleLoad();
    } else {
      image.addEventListener("load", handleLoad);
    }

    let lastWidth = canvas.getBoundingClientRect().width;
    const observer = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width ?? 0;
      // The mobile keyboard changes height only; rebuilding then is wasteful and jumps.
      if (Math.abs(nextWidth - lastWidth) < 1) {
        return;
      }
      lastWidth = nextWidth;
      dropletsRef.current = [];
      buildFog();
    });
    observer.observe(canvas);

    const handleVisibility = () => {
      if (document.hidden && frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      } else if (!document.hidden) {
        requestTick();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      image.removeEventListener("load", handleLoad);
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [buildFog, mobileSrc, paint, reduceMotion, requestTick, src]);

  useEffect(() => {
    if (!onReady) {
      return;
    }

    onReady({
      setReveal: (value) => {
        targetRevealRef.current = Math.min(1, Math.max(0, value));
        if (reduceMotion) {
          revealRef.current = targetRevealRef.current;
          paint();
          return;
        }
        requestTick();
      },
      refog: () => {
        manualStrokesRef.current = [];
        targetRevealRef.current = 0;
        if (reduceMotion) {
          revealRef.current = 0;
          paint();
          return;
        }
        requestTick();
      },
      clear: () => {
        targetRevealRef.current = 1;
        if (reduceMotion) {
          revealRef.current = 1;
          paint();
          return;
        }
        requestTick();
      },
    });
  }, [onReady, paint, reduceMotion, requestTick]);

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (reduceMotion || event.buttons === 0) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const { dpr, width, height } = sizeRef.current;
    manualStrokesRef.current.push({
      x: (event.clientX - rect.left) * dpr,
      y: (event.clientY - rect.top) * dpr,
      r: Math.min(width, height) * 0.08,
    });

    // Keep the list bounded so long drags do not grow without limit.
    if (manualStrokesRef.current.length > 400) {
      manualStrokesRef.current.splice(0, manualStrokesRef.current.length - 400);
    }

    paint();
  };

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      onPointerMove={handlePointerMove}
      className="fogged-scene absolute inset-0 h-full w-full"
    />
  );
};
