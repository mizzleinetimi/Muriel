// Speech Service - Web Speech API with ElevenLabs fallback
export class SpeechService {
  constructor() {
    this.preferElevenLabs = false;
    this.elevenLabsKey = '';
    this.voiceId = '2tTjAGX0n5ajDazDcWk'; // Scary ElevenLabs voice
    this.webSpeechVoice = null;
    this.audioQueue = [];
    this.isPlaying = false;
  }

  async initialize(settings) {
    this.preferElevenLabs = settings.preferElevenLabs;
    this.elevenLabsKey = settings.elevenLabsApiKey;
    await this.loadWebSpeechVoice();
  }

  async loadWebSpeechVoice() {
    return new Promise((resolve) => {
      const loadVoices = () => {
        const voices = speechSynthesis.getVoices();
        // Prefer a ghostly/ethereal sounding voice
        this.webSpeechVoice = voices.find(v => 
          v.name.includes('Samantha') || 
          v.name.includes('Karen') ||
          v.lang.startsWith('en')
        ) || voices[0];
        resolve();
      };

      if (speechSynthesis.getVoices().length) {
        loadVoices();
      } else {
        speechSynthesis.onvoiceschanged = loadVoices;
      }
    });
  }

  async speak(text) {
    if (!text) return;

    this.audioQueue.push(text);
    if (!this.isPlaying) {
      await this.processQueue();
    }
  }

  async processQueue() {
    if (this.audioQueue.length === 0) {
      this.isPlaying = false;
      return;
    }

    this.isPlaying = true;
    const text = this.audioQueue.shift();

    if (this.preferElevenLabs && this.elevenLabsKey) {
      await this.speakWithElevenLabs(text);
    } else {
      await this.speakWithWebSpeech(text);
    }

    await this.processQueue();
  }

  async speakWithWebSpeech(text) {
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = this.webSpeechVoice;
      utterance.rate = 1.0;
      utterance.pitch = 1.1; // Slightly higher for ghostly effect
      utterance.onend = resolve;
      utterance.onerror = resolve;
      speechSynthesis.speak(utterance);
    });
  }

  async speakWithElevenLabs(text) {
    try {
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': this.elevenLabsKey
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_monolingual_v1',
            voice_settings: { stability: 0.5, similarity_boost: 0.75 }
          })
        }
      );

      if (!response.ok) throw new Error('ElevenLabs API failed');

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      
      return new Promise((resolve) => {
        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          resolve();
        };
        audio.play();
      });
    } catch (e) {
      console.error('[Muriel] ElevenLabs failed, using Web Speech:', e);
      return this.speakWithWebSpeech(text);
    }
  }
}
