/** Petits sons synthétisés : aucun fichier audio à charger. */
let ctx: AudioContext | null = null;

const NOTES = { tick: [660], drop: [880, 1180], lift: [220, 330], win: [523, 659, 784, 1047] } as const;

export function play(kind: keyof typeof NOTES, muted: boolean) {
  if (muted || typeof window === "undefined" || !window.AudioContext) return;
  ctx ??= new AudioContext();
  void ctx.resume();
  NOTES[kind].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = ctx!.currentTime + i * 0.09;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.2);
  });
}
