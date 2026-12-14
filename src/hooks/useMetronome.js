import { useCallback, useEffect, useRef, useState } from 'react';
import { audioClock, scheduleClick } from '../utils/guitarSound.js';

// 4/4 메트로놈. 시작하면 한 마디 카운트인 뒤 마디마다 onBar(0, 1, 2 …)를 부른다.
// 소리는 오디오 시계로 미리 예약하고(흔들림 없음), 화면 표시와 onBar는 그 시각에 맞춰 부른다.
const LOOKAHEAD = 0.12; // 초
const BEATS = 4;

export function useMetronome(bpm, onBar) {
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1); // 지금 박(0~3)
  const [bar, setBar] = useState(-1); // -1 = 카운트인
  const onBarRef = useRef(onBar);
  onBarRef.current = onBar;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const engine = useRef(null);

  const stop = useCallback(() => {
    const current = engine.current;
    engine.current = null;
    if (!current) return;
    window.clearInterval(current.timer);
    current.timeouts.forEach((id) => window.clearTimeout(id));
    setRunning(false); setBeat(-1); setBar(-1);
  }, []);

  const start = useCallback(() => {
    const context = audioClock();
    if (!context || engine.current) return;
    const current = { next: context.currentTime + 0.1, count: 0, timer: 0, timeouts: new Set() };
    engine.current = current;
    const tick = () => {
      if (engine.current !== current) return;
      while (current.next < context.currentTime + LOOKAHEAD) {
        const index = current.count;
        const beatInBar = index % BEATS;
        const barIndex = Math.floor(index / BEATS) - 1; // 첫 마디는 카운트인(-1)
        scheduleClick(current.next, beatInBar === 0);
        const id = window.setTimeout(() => {
          current.timeouts.delete(id);
          if (engine.current !== current) return;
          setBeat(beatInBar); setBar(barIndex);
          if (beatInBar === 0 && barIndex >= 0) onBarRef.current?.(barIndex);
        }, Math.max(0, (current.next - context.currentTime) * 1000));
        current.timeouts.add(id);
        current.next += 60 / bpmRef.current;
        current.count += 1;
      }
    };
    current.timer = window.setInterval(tick, 25);
    tick();
    setRunning(true);
  }, []);

  useEffect(() => stop, [stop]);
  return { running, beat, bar, start, stop, toggle: () => (engine.current ? stop() : start()) };
}
