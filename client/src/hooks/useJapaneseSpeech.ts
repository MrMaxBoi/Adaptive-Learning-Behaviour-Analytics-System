import { useEffect, useMemo, useState } from 'react';

/**
 * Tap-to-hear pronunciation using the browser's built-in speech synthesis
 * (Web Speech API). No audio files, no network, no dependency. The button is
 * only offered when the device actually has a Japanese voice; otherwise
 * `available` is false and the UI hides it rather than reading kana with an
 * English voice. Voice quality depends on the device.
 */
export function useJapaneseSpeech() {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);

  useEffect(() => {
    if (!synth) return;
    const pick = () => {
      const voices = synth.getVoices();
      setVoice(
        voices.find((v) => v.lang === 'ja-JP') ??
          voices.find((v) => v.lang.toLowerCase().startsWith('ja')) ??
          null,
      );
    };
    pick();
    // Voices load asynchronously in most browsers.
    synth.addEventListener('voiceschanged', pick);
    return () => synth.removeEventListener('voiceschanged', pick);
  }, [synth]);

  return useMemo(
    () => ({
      available: Boolean(synth && voice),
      speak(text: string) {
        if (!synth || !voice) return;
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.8; // a little slower than conversational, for learners
        synth.speak(u);
      },
      cancel() {
        synth?.cancel();
      },
    }),
    [synth, voice],
  );
}
