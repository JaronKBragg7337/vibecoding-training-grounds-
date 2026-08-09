import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ThreeWorld, type ManipulationMode, type WorldPerformance } from '../world/ThreeWorld';
import type { FloatingJoystickState } from '../world/InputController';
import { worldStore } from '../core/worldStore';

export interface WorldCanvasHandle {
  setManipulationMode: (mode: ManipulationMode) => void;
  focusSelected: () => void;
  getManipulationMode: () => ManipulationMode;
}

interface WorldCanvasProps {
  onReady: () => void;
  onPerformance: (performance: WorldPerformance) => void;
}

const hiddenJoystick: FloatingJoystickState = {
  visible: false,
  originX: 0,
  originY: 0,
  knobX: 0,
  knobY: 0,
};

export const WorldCanvas = forwardRef<WorldCanvasHandle, WorldCanvasProps>(function WorldCanvas(
  { onReady, onPerformance },
  forwardedRef,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<ThreeWorld | undefined>(undefined);
  const [joystick, setJoystick] = useState<FloatingJoystickState>(hiddenJoystick);

  useImperativeHandle(forwardedRef, () => ({
    setManipulationMode: (mode) => worldRef.current?.setManipulationMode(mode),
    focusSelected: () => worldRef.current?.focusSelected(),
    getManipulationMode: () => worldRef.current?.getManipulationMode() ?? 'select',
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const world = new ThreeWorld(canvas, worldStore, {
      onJoystick: setJoystick,
      onReady,
      onPerformance,
    });
    worldRef.current = world;
    return () => {
      world.dispose();
      worldRef.current = undefined;
    };
  }, [onPerformance, onReady]);

  return (
    <div className="world-viewport" role="region" aria-label="Playable 3D programming world">
      <canvas ref={canvasRef} className="world-canvas" aria-label="Vibecoding Training Grounds world" />
      <div className="crosshair" aria-hidden="true"><span /><span /></div>
      <div
        className={`floating-stick ${joystick.visible ? 'is-visible' : ''}`}
        style={{ left: joystick.originX, top: joystick.originY }}
        aria-hidden="true"
      >
        <div
          className="floating-stick__knob"
          style={{ transform: `translate(${joystick.knobX - joystick.originX}px, ${joystick.knobY - joystick.originY}px)` }}
        />
      </div>
      <div className="touch-hint touch-hint--left" aria-hidden="true">move</div>
      <div className="touch-hint touch-hint--right" aria-hidden="true">look</div>
    </div>
  );
});
