/**
 * The sound at the end of a rest. It is a help and never the only signal: phones play it only
 * while the app is open, and iPhones only when they are not on silent.
 */

let audio: AudioContext | undefined;
/** Whether another rest has started since the sound was played. */
let isNeeded = false;

const resume = () => void audio?.resume().catch(() => {});

/** Browsers allow sound only after a tap, so this belongs to the tap on a set. */
export function readySound() {
  isNeeded = true;
  if (audio?.state === "running") return;
  // One that stopped when the phone was locked does not always start again.
  dropSound();
  audio = new AudioContext();
  resume();
  document.addEventListener("visibilitychange", resume);
}

/** Saves battery while there is nothing to wait for. */
export function dropSound() {
  document.removeEventListener("visibilitychange", resume);
  void audio?.close().catch(() => {});
  audio = undefined;
}

/** Three short notes, the last one higher and longer. */
export function playSound() {
  if (audio?.state !== "running") return dropSound();
  isNeeded = false;
  const notes = [
    { pitch: 660, at: 0, length: 0.14 },
    { pitch: 660, at: 0.22, length: 0.14 },
    { pitch: 990, at: 0.44, length: 0.4 },
  ];
  for (const { pitch, at, length } of notes) {
    const start = audio.currentTime + at;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.frequency.value = pitch;
    // It would crackle without a soft beginning and end.
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.4, start + 0.02);
    volume.gain.setValueAtTime(0.4, start + length - 0.06);
    volume.gain.linearRampToValueAtTime(0, start + length);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + length);
    if (at === notes.at(-1)!.at) note.onended = () => isNeeded || dropSound();
  }
}
