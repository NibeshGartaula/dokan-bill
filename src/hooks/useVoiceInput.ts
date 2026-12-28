import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../types';

interface SpeechRecognitionResultLike {
  readonly 0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly results: { readonly 0: SpeechRecognitionResultLike };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useVoiceInput(lang: Language, onResult: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<'unsupported' | 'failed' | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const supported = getSpeechCtor() !== null;

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggle = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setError('unsupported');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    setError(null);
    const rec = new Ctor();
    rec.lang = lang === 'ne' ? 'ne-NP' : lang === 'hi' ? 'hi-IN' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) onResult(transcript);
    };
    rec.onerror = () => {
      setError('failed');
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setError('failed');
      setListening(false);
    }
  }, [lang, listening, onResult]);

  return { supported, listening, error, toggle };
}
