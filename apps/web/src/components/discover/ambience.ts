// Non-musical soundscape. Filtered noise for wind and short, irregular bird calls.
export function startAmbience() {
  const ctx = new AudioContext();
  const output = ctx.createGain();
  output.gain.value = 0;
  output.gain.linearRampToValueAtTime(0.24, ctx.currentTime + 1);
  output.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const leaves = ctx.createBufferSource();
  leaves.buffer = noise;
  leaves.loop = true;
  const breeze = ctx.createBiquadFilter();
  breeze.type = "lowpass";
  breeze.frequency.value = 820;
  const swell = ctx.createOscillator();
  swell.frequency.value = 0.085;
  const depth = ctx.createGain();
  depth.gain.value = 360;
  swell.connect(depth).connect(breeze.frequency);
  leaves.connect(breeze).connect(output);
  swell.start();
  leaves.start();
  let timer: number;
  function birds() {
    const pitch = 1500 + Math.random() * 1000;
    for (let n = 0; n < 3; n++) {
      const t = ctx.currentTime + 0.6 + n * 0.18;
      const bird = ctx.createOscillator(),
        level = ctx.createGain();
      bird.frequency.setValueAtTime(pitch, t);
      bird.frequency.exponentialRampToValueAtTime(
        pitch * (1.2 + Math.random() * 0.3),
        t + 0.06,
      );
      bird.frequency.exponentialRampToValueAtTime(pitch * 0.85, t + 0.13);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(0.038, t + 0.024);
      level.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      bird.connect(level).connect(output);
      bird.start(t);
      bird.stop(t + 0.14);
    }
    timer = window.setTimeout(birds, 4000 + Math.random() * 8000);
  }
  birds();
  function visibility() {
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  }
  document.addEventListener("visibilitychange", visibility);
  return {
    stop() {
      document.removeEventListener("visibilitychange", visibility);
      clearTimeout(timer);
      void ctx.close();
    },
  };
}
