'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: {transcript: string};
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};

type SpeechRecognitionErrorLike = {
  error: string;
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

export function useVoiceToText(
  onTranscript: (transcript: string) => void,
  unsupportedMessage = 'Voice input is not supported by this browser. You can type instead.'
) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const [interimText, setInterimText] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => () => {
    recognitionRef.current?.stop();
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  const toggle = useCallback(() => {
    setError('');
    if (listening) {
      stop();
      return;
    }

    const speechWindow = window as SpeechRecognitionWindow;
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError(unsupportedMessage);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'bn-BD';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let finalTranscript = '';
      let nextInterimText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalTranscript += result[0].transcript;
        else nextInterimText += result[0].transcript;
      }

      if (finalTranscript.trim()) onTranscriptRef.current(finalTranscript.trim());
      setInterimText(nextInterimText);
    };
    recognition.onerror = (event) => {
      setError(event.error === 'not-allowed'
        ? 'Microphone access was denied. Allow microphone access or type instead.'
        : 'ভয়েস ইনপুট সম্পন্ন করা যায়নি। আবার চেষ্টা করুন অথবা লিখে দিন।');
      setListening(false);
      setInterimText('');
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setListening(false);
      setInterimText('');
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setError('Voice input could not be started. Check microphone access or type instead.');
    }
  }, [listening, stop, unsupportedMessage]);

  return {
    listening,
    error,
    interimText,
    toggle,
    stop,
    clearError: () => setError(''),
  };
}
