import { useEffect, useState } from "react";

export interface Viewport {
  width: number;
  height: number;
  /** Taller than wide: phones held upright. */
  portrait: boolean;
}

function measure(): Viewport {
  const width = window.innerWidth;
  const height = window.innerHeight;
  return { width, height, portrait: height > width * 1.05 };
}

/** Window size, for layout decisions the planet's framing depends on. */
export function useViewport(): Viewport {
  const [viewport, setViewport] = useState(measure);
  useEffect(() => {
    const update = () => setViewport(measure());
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  return viewport;
}
