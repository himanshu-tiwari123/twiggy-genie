type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const problems: Record<string, string> = {
  "not-allowed": "Allow microphone access for this site, then try again.",
  "audio-capture": "No microphone detected. Check your input device.",
  "service-not-allowed": "Speech recognition is blocked in this browser.",
  "network": "Speech recognition needs a connection. Try again or type.",
  "no-speech": "No speech detected. Try speaking closer to the microphone.",
  "language-not-supported": "Try the other language or type your request.",
};

export function listen(browser: SpeechWindow, language: string, finish: (text: string, error: string) => void) {
  const Engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  if (!Engine) {
    finish("", "Voice input is unavailable here. Try Chrome or type your request.");
    return;
  }
  const mic = new Engine();
  mic.lang = language;
  mic.continuous = false;
  mic.interimResults = false;
  let done = false;
  function complete(text: string, error = "") {
    if (done) return;
    done = true;
    clearTimeout(timer);
    finish(text, error);
  }
  mic.onresult = event => {
    const text = Array.from(event.results, r => r[0]?.transcript ?? "").join(" ").trim();
    if (text) complete(text);
  };
  mic.onerror = event => complete("", problems[event.error] ?? "Couldn’t hear that. Try again or type.");
  mic.onend = () => complete("", problems["no-speech"]);
  const stop = () => {
    if (!done) mic.stop();
  };
  const timer = setTimeout(stop, 20000);
  try { mic.start(); }
  catch { complete("", "Couldn’t start the microphone. Check browser permissions."); }
  return {
    stop,
    dispose() {
      clearTimeout(timer);
      if (!done) {
        done = true;
        mic.abort();
      }
    },
  };
}
