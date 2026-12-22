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
    let live = true;
    const done = () => {
      clearTimeout(late);
      if (live) onReady();
    };
    // A driver that never reports back must not keep the village hidden.
    const late = setTimeout(done, 12_000);
    gl.debug.checkShaderErrors = import.meta.env.DEV;
    gl.compileAsync(scene, camera).then(done, done);
    return () => {
      live = false;
      clearTimeout(late);
    };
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
