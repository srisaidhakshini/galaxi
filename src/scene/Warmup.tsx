/// <reference types="vite/client" />
import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

/**
 * Prepares every shader before the first frame. The browser does the work in
 * the background, so the page stays responsive while the village gets ready.
 */
export function Warmup({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    const began = performance.now();
    let next: ReturnType<typeof setTimeout>;
    gl.debug.checkShaderErrors = import.meta.env.DEV;
    // Like three's own compileAsync, but it stops when the page moves on and
    // does not trip over materials that were removed while it waited.
    const waiting = gl.compile(scene, camera);
    const look = () => {
      for (const material of waiting) {
        const { currentProgram } = gl.properties.get(material) as {
          currentProgram?: { isReady: () => boolean };
        };
        if (!currentProgram || currentProgram.isReady())
          waiting.delete(material);
      }
      // A driver that never reports back must not keep the village hidden.
      if (!waiting.size || performance.now() - began > 12_000) onReady();
      else next = setTimeout(look, 10);
    };
    next = setTimeout(look, 10);
    return () => clearTimeout(next);
  }, []);
  return null;
}

/** Shown until the first frame. */
export function Preparing() {
  return (
    <div className="scene-preparing" role="status">
      <svg viewBox="0 0 80 96" width="80" height="96" aria-hidden="true">
        <path d="M29 44h22l7 46H22z" fill="#fbf3e2" />
        <path d="M27 45a13 13 0 0 1 26 0z" fill="#a8563f" />
        <path d="M36 90V77a4 4 0 0 1 8 0v13z" fill="#a8563f" />
        <g className="preparing-sails" fill="#fffaf0" stroke="#7d5a43">
          {[0, 90, 180, 270].map((turn) => (
            <path
              key={turn}
              d="M39 38V4h9v26z"
              transform={`rotate(${turn + 20} 40 40)`}
            />
          ))}
          <circle cx="40" cy="40" r="3" fill="#7d5a43" />
        </g>
      </svg>
      Preparing your village
    </div>
  );
}
