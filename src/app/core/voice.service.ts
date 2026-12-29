import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';

export class VoiceUnavailableError extends Error {}

interface WebSpeech {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
}

/** Speech to text. On the phone it uses Android's built-in speech dialog. */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  async listen(prompt: string): Promise<string | null> {
    if (Capacitor.isNativePlatform()) {
      const { available } = await SpeechRecognition.available();
      if (!available) throw new VoiceUnavailableError('Speech recognition is not available on this phone');
      const perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== 'granted') throw new VoiceUnavailableError('Microphone permission was denied');
      const res = await SpeechRecognition.start({
        language: 'en-IN',
        maxResults: 1,
        prompt,
        partialResults: false,
        popup: true,
      });
      return res.matches?.[0] ?? null;
    }
    // Desktop browser (testing only)
    const w = window as unknown as { SpeechRecognition?: new () => WebSpeech; webkitSpeechRecognition?: new () => WebSpeech };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) throw new VoiceUnavailableError('Voice input is not supported in this browser');
    return new Promise((resolve, reject) => {
      const r = new Ctor();
      r.lang = 'en-IN';
      r.interimResults = false;
      r.maxAlternatives = 1;
      let got = false;
      r.onresult = (e) => {
        got = true;
        resolve(e.results[0][0].transcript);
      };
      r.onerror = () => reject(new VoiceUnavailableError('Could not hear anything'));
      r.onend = () => {
        if (!got) resolve(null);
      };
      r.start();
    });
  }
}
