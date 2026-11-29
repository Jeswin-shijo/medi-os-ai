import { useCallback, useEffect, useRef, useState } from 'react';

/** Languages for speaking a question. Tamil (India) also captures the English words mixed in. */
export type SpeechLang = 'en-IN' | 'ta-IN';

type ResultLike = { isFinal: boolean; 0: { transcript: string } };
type EventLike = { resultIndex: number; results: ArrayLike<ResultLike> };
type RecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: EventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => RecognitionLike;

const recognitionCtor = (): RecognitionCtor | undefined => {
  const w = window as Window & { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access was denied. Allow the microphone for this site and try again.',
  'service-not-allowed': 'Microphone access was denied. Allow the microphone for this site and try again.',
  'audio-capture': 'No microphone was found.',
  'language-not-supported': 'This browser cannot recognise the chosen language.',
  network: 'Speech recognition needs an internet connection.',
};

/**
 * Speak a question instead of typing it. One utterance per press: the final words go to onFinal
 * (added to what is already typed), interim words show while speaking.
 */
export function useSpeechInput(onFinal: (text: string) => void, onError?: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const ref = useRef<RecognitionLike | null>(null);
  const supported = typeof window !== 'undefined' && !!recognitionCtor();
  // Keep the latest callbacks without restarting the recogniser.
  const finalRef = useRef(onFinal);
  const errorRef = useRef(onError);
  useEffect(() => {
    finalRef.current = onFinal;
    errorRef.current = onError;
  });

  useEffect(() => () => ref.current?.abort(), []);

  const stop = useCallback(() => {
    ref.current?.stop();
  }, []);

  const start = useCallback((lang: SpeechLang) => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      errorRef.current?.('Voice input needs Chrome or Edge.');
      return;
    }
    ref.current?.abort();
    const r = new Ctor();
    ref.current = r;
    r.lang = lang;
    r.continuous = false;
    r.interimResults = true;
    r.onresult = (event) => {
      let live = '';
      let done = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) done += res[0].transcript;
        else live += res[0].transcript;
      }
      setInterim(live.trim());
      if (done.trim()) finalRef.current(done.trim());
    };
    r.onerror = (event) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') errorRef.current?.(ERRORS[event.error] ?? `Voice input stopped: ${event.error}`);
    };
    r.onend = () => {
      if (ref.current === r) ref.current = null;
      setListening(false);
      setInterim('');
    };
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
      errorRef.current?.('Could not start the microphone. Check the browser permission and try again.');
    }
  }, []);

  return { supported, listening, interim, start, stop };
}
