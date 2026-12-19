import { useEffect, useRef } from "react";

export function useAudioMeter(audio, playing) {
  const bars = useRef(null);
  const graph = useRef(null);
  useEffect(() => {
    let frame;
    if (!playing || !audio.current || !bars.current) return;
    const element = audio.current;
    try {
      if (graph.current?.element !== element) {
        graph.current?.context.close().catch(() => {});
        const context = new (window.AudioContext || window.webkitAudioContext)();
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaElementSource(element).connect(analyser);
        analyser.connect(context.destination);
        graph.current = { context, analyser, element };
      }
      const { context, analyser } = graph.current;
      context.resume().catch(() => {});
      const values = new Uint8Array(analyser.fftSize);
      function draw() {
        if (!bars.current) return;
        analyser.getByteTimeDomainData(values);
        const width = Math.floor(values.length / bars.current.childElementCount);
        [...bars.current.children].forEach((bar, i) => {
          let peak = 0;
          for (let j = i * width; j < (i + 1) * width; j++)
            peak = Math.max(peak, Math.abs(values[j] - 128));
          bar.style.transform = "scaleY(" + Math.min(2, .1 + peak / 40) + ")";
        });
        frame = requestAnimationFrame(draw);
      }
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) draw();
    } catch {}
    return () => {
      cancelAnimationFrame(frame);
      if (bars.current) for (const bar of bars.current.children) bar.style.transform = "";
    };
  }, [playing, audio]);
  useEffect(() => () => { graph.current?.context.close().catch(() => {}); }, []);
  return bars;
}
