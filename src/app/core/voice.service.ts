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
  /** Ends the current listening session, keeping what was heard so far. */
  stopNow: () => void = () => undefined;

  async listen(_prompt: string, onPartial?: (text: string) => void): Promise<string | null> {
    if (Capacitor.isNativePlatform()) {
      const { available } = await SpeechRecognition.available();
      if (!available) throw new VoiceUnavailableError('Speech recognition is not available on this phone');
      const perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== 'granted') throw new VoiceUnavailableError('Microphone permission was denied');
      await SpeechRecognition.removeAllListeners();
      return new Promise<string | null>((resolve, reject) => {
        let last = '';
        let finished = false;
        const finish = (err?: Error) => {
          if (finished) return;
          finished = true;
          clearTimeout(guard);
          void SpeechRecognition.removeAllListeners();
          void SpeechRecognition.stop().catch(() => undefined);
          if (err) reject(err);
          else resolve(last.trim() || null);
        };
        const guard = setTimeout(() => finish(), 25000);
        this.stopNow = () => finish();
        void SpeechRecognition.addListener('partialResults', (d) => {
          last = d.matches?.[0] ?? last;
          onPartial?.(last);
        });
        void SpeechRecognition.addListener('listeningState', (d) => {
          if (d.status === 'stopped') setTimeout(() => finish(), 700);
        });
        SpeechRecognition.start({ language: 'en-IN', maxResults: 1, partialResults: true, popup: false }).catch(() =>
          finish(new VoiceUnavailableError('Could not start the microphone')),
        );
      });
    }
    // Desktop browser (testing only)
    const w = window as unknown as { SpeechRecognition?: new () => WebSpeech; webkitSpeechRecognition?: new () => WebSpeech };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) throw new VoiceUnavailableError('Voice input is not supported in this browser');
    return new Promise((resolve, reject) => {
      const r = new Ctor();
      r.lang = 'en-IN';
      r.interimResults = true;
      r.maxAlternatives = 1;
      let got = false;
      r.onresult = (e) => {
        got = true;
        onPartial?.(e.results[0][0].transcript);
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
