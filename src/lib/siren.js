/**
 * The SOS siren, synthesised so there is no audio file that can fail to load.
 *
 * The rise and fall comes from a second oscillator rather than a timer:
 * browsers throttle timers in background tabs, and a panel left behind another
 * window is exactly when this has to keep sounding.
 */
let ctx = null;
let nodes = null;

const context = () => {
    if (!ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (Ctor) ctx = new Ctor();
    }
    return ctx;
};

export const isSoundReady = () => context()?.state === 'running';

/** Browsers refuse audio until the user interacts; call this from a click. */
export const enableSound = async () => {
    const c = context();
    if (!c) return false;
    try { await c.resume(); } catch { return false; }
    return c.state === 'running';
};

export const onSoundStateChange = (callback) => {
    const c = context();
    c?.addEventListener('statechange', callback);
    return () => c?.removeEventListener('statechange', callback);
};

export const startSiren = () => {
    const c = context();
    if (!c || nodes) return;
    const tone = c.createOscillator();
    const sweep = c.createOscillator();
    const depth = c.createGain();
    const volume = c.createGain();
    tone.type = 'square';
    tone.frequency.value = 900;
    sweep.frequency.value = 1.5;
    depth.gain.value = 350;
    volume.gain.value = 0.35;
    sweep.connect(depth).connect(tone.frequency);
    tone.connect(volume).connect(c.destination);
    tone.start();
    sweep.start();
    nodes = { tone, sweep, volume };
};

export const stopSiren = () => {
    if (!nodes) return;
    nodes.tone.stop();
    nodes.sweep.stop();
    nodes.volume.disconnect();
    nodes = null;
};

/** A short burst, so whoever is on duty can check their volume. */
export const testSiren = async () => {
    if (!(await enableSound()) || nodes) return;
    startSiren();
    setTimeout(stopSiren, 900);
};
