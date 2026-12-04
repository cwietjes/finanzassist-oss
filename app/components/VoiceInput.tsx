'use client';

import React, { useState, useEffect, useRef } from 'react';

type SpeechRecognitionLike = {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onstart: (() => void) | null;
    onend: (() => void) | null;
    onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    start: () => void;
    stop: () => void;
};
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;
import { Mic } from 'lucide-react';

interface VoiceInputProps {
    onTranscript: (text: string) => void;
    className?: string;
    placeholder?: string;
}

export default function VoiceInput({ onTranscript, className = '', placeholder = 'Sprechen...' }: VoiceInputProps) {
    const [isListening, setIsListening] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
            const SpeechRecognition = w.SpeechRecognition || w.webkitSpeechRecognition;
            if (SpeechRecognition) {
                const reco = new SpeechRecognition();
                reco.continuous = false;
                reco.interimResults = false;
                reco.lang = 'de-DE';

                reco.onstart = () => setIsListening(true);
                reco.onend = () => setIsListening(false);
                reco.onresult = (event) => {
                    const text = event.results[0][0].transcript;
                    onTranscript(text);
                };

                recognitionRef.current = reco;
            }
        }
    }, [onTranscript]);

    const toggleListening = () => {
        const recognition = recognitionRef.current;
        if (!recognition) {
            setNotice('Spracherkennung wird von diesem Browser nicht unterstützt.');
            return;
        }
        setNotice(null);

        if (isListening) {
            recognition.stop();
        } else {
            recognition.start();
        }
    };

    return (
        <span className="relative inline-flex">
        <button
            type="button"
            onClick={toggleListening}
            className={`
                relative flex items-center justify-center p-2 rounded-xl transition-all duration-300
                ${isListening ? 'bg-red-500 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white'}
                ${className}
            `}
            title={isListening ? 'Zuhören stoppen' : 'Sprechen'}
        >
            {isListening ? (
                <>
                    <span className="absolute inset-0 rounded-xl bg-red-500 animate-ping opacity-20"></span>
                    <Mic className="w-5 h-5 animate-pulse" />
                </>
            ) : (
                <Mic className="w-5 h-5" />
            )}
        </button>
        <span
            role="status"
            className={notice ? 'absolute right-0 top-full z-10 mt-1 w-56 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-300' : 'sr-only'}
        >
            {notice}
        </span>
        </span>
    );
}
