/**
 * Game sound, synthesized in the browser. No audio files.
 *
 * Every sound here is built from oscillators and noise at call time, which
 * suits this project: nothing to download, nothing to license, no bytes added
 * to a client whose whole point is being a static page. It also means a sound
 * is tuned by changing a number rather than re-sourcing a file.
 *
 * The palette is deliberately dry and percussive — short envelopes, clean
 * intervals — to sit with the board's Art Deco look rather than fight it.
 *
 * Browsers refuse to start audio before a user gesture, so the context is
 * created lazily on the first sound and resumed on the first interaction.
 */

/** Master level. Sound should support the game, never dominate it. */
const MASTER_GAIN = 0.32;

const STORAGE_KEY = "solotycoon-muted";

type Wave = OscillatorType;

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    // Honour the previous session's choice before any sound can play.
    if (typeof localStorage !== "undefined") {
      this.muted = localStorage.getItem(STORAGE_KEY) === "1";
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage?.setItem(STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // Private browsing can refuse storage; muting still works this session.
    }
  }

  /** Resumes a context suspended by autoplay policy. Safe to call often. */
  unlock(): void {
    void this.ctx?.resume().catch(() => {});
  }

  private engine(): { ctx: AudioContext; master: GainNode } | null {
    if (this.muted) return null;
    if (typeof window === "undefined") return null;

    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = MASTER_GAIN;
      this.master.connect(this.ctx.destination);
    }
    // A context created before the first gesture starts suspended.
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
    return this.master ? { ctx: this.ctx, master: this.master } : null;
  }

  /** One second of white noise, reused for every percussive sound. */
  private noise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  /**
   * A single pitched note with a percussive envelope.
   *
   * `at` is an offset in seconds, so a caller can lay out a short melody
   * without waiting on timers — the audio clock is far steadier than
   * setTimeout for anything rhythmic.
   */
  private tone(
    freq: number,
    { at = 0, dur = 0.18, gain = 0.5, wave = "sine" as Wave, glideTo = 0 },
  ): void {
    const eng = this.engine();
    if (!eng) return;
    const { ctx, master } = eng;
    const t = ctx.currentTime + at;

    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    if (glideTo > 0) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur);

    const env = ctx.createGain();
    // Fast attack, exponential decay — a struck sound rather than a pad.
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(env).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** A filtered noise burst — clicks, rattles, thunks. */
  private burst(
    { at = 0, dur = 0.09, gain = 0.5, freq = 1800, q = 1, type = "bandpass" as BiquadFilterType },
  ): void {
    const eng = this.engine();
    if (!eng) return;
    const { ctx, master } = eng;
    const t = ctx.currentTime + at;

    const src = ctx.createBufferSource();
    src.buffer = this.noise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter).connect(env).connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // --- The palette --------------------------------------------------------

  /** Dice leaving the hand: a scatter of wooden clicks, decaying. */
  dice(): void {
    // Irregular spacing is what makes it read as tumbling rather than a
    // machine-gun of identical taps. Each click gets a low body under a
    // bright edge — a single narrow band sounds like static, not wood.
    const beats = [0, 0.05, 0.09, 0.15, 0.2, 0.24, 0.3, 0.38, 0.46, 0.55, 0.62];
    beats.forEach((at, i) => {
      const decay = 1 - (i / beats.length) * 0.75;
      this.burst({
        at,
        dur: 0.055,
        gain: 0.5 * decay,
        freq: 1400 + Math.random() * 1800,
        q: 1.2,
      });
      this.burst({ at, dur: 0.07, gain: 0.34 * decay, freq: 320, q: 0.7, type: "lowpass" });
    });
  }

  /** One tile of travel. Pitch climbs with distance so a long move builds. */
  hop(step: number, total: number): void {
    const progress = total > 1 ? step / (total - 1) : 0;
    this.tone(320 + progress * 180, { dur: 0.07, gain: 0.18, wave: "triangle" });
    this.burst({ dur: 0.03, gain: 0.1, freq: 2600, q: 2 });
  }

  /** Property acquired: a confident two-note rise. */
  buy(): void {
    this.tone(523.25, { dur: 0.12, gain: 0.4, wave: "triangle" }); // C5
    this.tone(783.99, { at: 0.09, dur: 0.26, gain: 0.42, wave: "triangle" }); // G5
    this.burst({ at: 0.09, dur: 0.05, gain: 0.12, freq: 5200, q: 1 });
  }

  /** Money out: a low descending thunk. */
  pay(): void {
    this.tone(240, { dur: 0.26, gain: 0.42, wave: "sawtooth", glideTo: 90 });
    this.burst({ dur: 0.07, gain: 0.16, freq: 420, q: 0.8, type: "lowpass" });
  }

  /** Money in: a bright coin ping, two close partials for shimmer. */
  receive(): void {
    this.tone(1046.5, { dur: 0.16, gain: 0.3, wave: "sine" }); // C6
    this.tone(1567.98, { at: 0.02, dur: 0.22, gain: 0.2, wave: "sine" }); // G6
  }

  /** Passing GO: a warm major arpeggio, the salary flourish. */
  passGo(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, { at: i * 0.075, dur: 0.3, gain: 0.34, wave: "triangle" }),
    );
  }

  /** Jail: a dull metallic clang, the door closing. */
  jail(): void {
    this.tone(180, { dur: 0.5, gain: 0.4, wave: "square", glideTo: 70 });
    this.burst({ dur: 0.3, gain: 0.22, freq: 900, q: 0.5, type: "lowpass" });
  }

  /** Your turn — quiet, since it fires unprompted. */
  yourTurn(): void {
    this.tone(880, { dur: 0.1, gain: 0.22, wave: "sine" });
    this.tone(1174.66, { at: 0.09, dur: 0.16, gain: 0.2, wave: "sine" });
  }

  /** Victory: a rising flourish with a held final chord. */
  win(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
      this.tone(f, { at: i * 0.1, dur: 0.34, gain: 0.3, wave: "triangle" }),
    );
    // The chord underneath lands with the top note and rings on. Its three
    // voices sum, so each is quieter than a single note would be — measured
    // at nearly 3x the rest of the palette before this was pulled down.
    [523.25, 659.25, 783.99].forEach((f) =>
      this.tone(f, { at: 0.4, dur: 1.1, gain: 0.13, wave: "sine" }),
    );
  }

  /** Defeat, or a bankruptcy — a sagging fall. */
  lose(): void {
    [523.25, 466.16, 415.3, 349.23].forEach((f, i) =>
      this.tone(f, { at: i * 0.13, dur: 0.36, gain: 0.3, wave: "triangle" }),
    );
  }
}

export const audio = new GameAudio();
