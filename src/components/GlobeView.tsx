import { useEffect, useRef, useState } from "react";
import type { Division, Signal } from "../../shared/types.ts";
import { Globe, type Framing } from "../globe/Globe.ts";

interface Props {
  divisions: Division[];
  framing: Framing;
  interactive?: boolean;
  labels?: boolean;
  className?: string;
  /** Called once with the planet, or with null when WebGL is unavailable. */
  onReady?: (globe: Globe | null) => void;
  onArrival?: (signal: Signal) => void;
  onSelectDivision?: (id: string) => void;
}

/** Mounts the planet and keeps it in step with React props. */
export function GlobeView({
  divisions,
  framing,
  interactive,
  labels,
  className,
  onReady,
  onArrival,
  onSelectDivision,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const globe = useRef<Globe | null>(null);
  const [failed, setFailed] = useState(false);

  // Callbacks live in a ref so the planet is built once, not on every render.
  const callbacks = useRef({ onReady, onArrival, onSelectDivision });
  callbacks.current = { onReady, onArrival, onSelectDivision };

  const divisionsKey = divisions.map((d) => `${d.id}:${d.name}`).join("|");
  const builtFor = useRef(divisionsKey);

  useEffect(() => {
    if (!host.current) return;
    let instance: Globe;
    try {
      instance = new Globe(host.current, {
        divisions,
        framing,
        interactive,
        labels,
        onArrival: (signal) => callbacks.current.onArrival?.(signal),
        onSelectDivision: (id) => callbacks.current.onSelectDivision?.(id),
      });
    } catch (error) {
      console.warn("The planet could not start (WebGL unavailable).", error);
      setFailed(true);
      callbacks.current.onReady?.(null);
      return;
    }
    globe.current = instance;
    builtFor.current = divisionsKey;
    callbacks.current.onReady?.(instance);
    return () => {
      globe.current = null;
      instance.dispose();
    };
    // Built once per mount; later prop changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!globe.current || builtFor.current === divisionsKey) return;
    builtFor.current = divisionsKey;
    globe.current.setDivisions(divisions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [divisionsKey]);

  useEffect(() => {
    globe.current?.setFraming(framing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [framing.cx, framing.cy, framing.r]);

  return (
    <div ref={host} className={`globe ${className ?? ""}`} aria-hidden="true">
      {failed && <div className="globe-fallback" />}
    </div>
  );
}
