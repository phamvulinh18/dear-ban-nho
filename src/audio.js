// Gentle music-box synthesizer (no external MP3 needed)

const MELODY_NOTES = [
  // "Happy Birthday to you" in F major (frequencies in Hz, beats)
  [261.63, 0.75], [261.63, 0.25], [293.66, 1.0], [261.63, 1.0], [349.23, 1.0], [329.63, 2.0],
  [261.63, 0.75], [261.63, 0.25], [293.66, 1.0], [261.63, 1.0], [392.00, 1.0], [349.23, 2.0],
  [261.63, 0.75], [261.63, 0.25], [523.25, 1.0], [440.00, 1.0], [349.23, 1.0], [329.63, 1.0], [293.66, 2.0],
  [466.16, 0.75], [466.16, 0.25], [440.00, 1.0], [349.23, 1.0], [392.00, 1.0], [349.23, 2.5],
];

export function createBlowTracker() {
  const skipTapFrames = 3;
  const warmupEnd = 13;
  let frames = 0;
  let avgSum = 0;
  let rmsSum = 0;
  let baselineAvg = 0;
  let baselineRms = 0;
  let progress = 0;

  return function pushSample(lowBandAvg, rms) {
    frames += 1;

    if (frames <= warmupEnd) {
      if (frames > skipTapFrames) {
        avgSum += lowBandAvg;
        rmsSum += rms;
        const count = frames - skipTapFrames;
        baselineAvg = avgSum / count;
        baselineRms = rmsSum / count;
      }
      return { triggered: false, progress: 0 };
    }

    const avgThreshold = Math.max(54, baselineAvg + 18);
    const rmsThreshold = Math.max(0.025, baselineRms * 1.75);
    const strongBurst = rms > Math.max(0.075, baselineRms * 2.6);
    const isBlowing = (lowBandAvg > avgThreshold && rms > rmsThreshold) || strongBurst;

    if (isBlowing) {
      progress = Math.min(1, progress + 0.2);
      if (progress >= 1) return { triggered: true, progress: 1 };
    } else {
      progress = Math.max(0, progress - 0.05);
      baselineAvg = baselineAvg * 0.97 + lowBandAvg * 0.03;
      baselineRms = baselineRms * 0.97 + rms * 0.03;
    }

    return { triggered: false, progress };
  };
}

export class DreamyAudio {
  constructor(bgmUrl = null) {
    this.bgmUrl = bgmUrl;
    this.bgmEl = null;
    this.bgmGain = null;
    this.ctx = null;
    this.master = null;
    this.isPlaying = false;
    this.timer = null;
    this.stepIndex = 0;
    this.micStream = null;
    this.micRaf = null;
  }

  ensureBgm() {
    if (!this.bgmUrl || this.bgmEl || !this.ctx) return;
    const el = new Audio(this.bgmUrl);
    el.loop = true;
    el.preload = 'auto';
    const src = this.ctx.createMediaElementSource(el);
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.72;
    src.connect(this.bgmGain);
    this.bgmGain.connect(this.ctx.destination);
    this.bgmEl = el;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;

      // Soft delay tail for dreamy music-box space
      const delay = this.ctx.createDelay();
      delay.delayTime.value = 0.34;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.28;
      delay.connect(feedback);
      feedback.connect(delay);

      this.master.connect(this.ctx.destination);
      this.master.connect(delay);
      delay.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playBellNote(freq, durationSec) {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.14, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.45, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(durationSec * 1.35, 0.75));

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(this.master);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + durationSec * 1.45);
    overtone.stop(now + durationSec * 1.45);
  }

  playSparkleChime() {
    this.ensureContext();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      setTimeout(() => {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.75);
      }, idx * 70);
    });
  }

  scheduleNextNote() {
    if (!this.isPlaying) return;
    const [freq, beats] = MELODY_NOTES[this.stepIndex];
    const beatMs = 460;
    const durMs = beats * beatMs;

    this.playBellNote(freq, durMs / 1000);
    this.stepIndex = (this.stepIndex + 1) % MELODY_NOTES.length;
    this.timer = setTimeout(() => this.scheduleNextNote(), durMs);
  }

  startMusic() {
    this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;
    if (this.bgmUrl) {
      this.ensureBgm();
      this.bgmEl?.play()?.catch(() => {});
      return;
    }
    this.scheduleNextNote();
  }

  stopMusic() {
    this.isPlaying = false;
    this.bgmEl?.pause();
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  toggleMusic() {
    if (this.isPlaying) {
      this.stopMusic();
      return false;
    }
    this.startMusic();
    return true;
  }

  async startMicBlowDetector(onBlow, onError, onLevel) {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      onError?.('Micro cần mở bằng link https:// — bạn hãy chạm giữ nút hồng để thổi nến nhé!');
      return;
    }

    try {
      this.ensureContext();
      // Duck speaker music softly while listening so phone speaker doesn't trigger mic
      this.master.gain.setTargetAtTime(0.03, this.ctx.currentTime, 0.05);
      this.bgmGain?.gain.setTargetAtTime(0.06, this.ctx.currentTime, 0.05);

      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const source = this.ctx.createMediaStreamSource(this.micStream);
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.28;
      source.connect(analyser);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      const pushSample = createBlowTracker();

      const tick = () => {
        if (!this.micStream) return;
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        let sum = 0;
        for (let i = 1; i <= 14; i++) sum += freqData[i];
        const lowBandAvg = sum / 14;

        let sq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sq += norm * norm;
        }
        const rms = Math.sqrt(sq / timeData.length);

        const { triggered, progress } = pushSample(lowBandAvg, rms);
        onLevel?.(progress);
        if (triggered) {
          this.stopMicBlowDetector();
          onBlow?.();
          return;
        }

        this.micRaf = requestAnimationFrame(tick);
      };

      this.micRaf = requestAnimationFrame(tick);
    } catch {
      this.stopMicBlowDetector();
      onError?.('Không bật được Micro. Hãy chạm giữ nút hồng để thổi nến!');
    }
  }

  stopMicBlowDetector() {
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.08);
    }
    if (this.ctx && this.bgmGain) {
      this.bgmGain.gain.setTargetAtTime(0.72, this.ctx.currentTime, 0.08);
    }
    if (this.micRaf) {
      cancelAnimationFrame(this.micRaf);
      this.micRaf = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
  }
}

