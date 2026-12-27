"use client";

import { useEffect, useRef, useState } from "react";
import { listen } from "./browser-speech";
import { SarvamVoice } from "./sarvam-voice";
import { Icon } from "../brand";

type Props = { reply: string; onText: (text: string) => void; disabled: boolean };

export function Voice(props: Props) {
  return process.env.NEXT_PUBLIC_VOICE_PROVIDER === "sarvam"
    ? <SarvamVoice {...props} /> : <BrowserVoice {...props} />;
}

function BrowserVoice({ reply, onText, disabled }: Props) {
  const mic = useRef<ReturnType<typeof listen>>(undefined);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  const [lang, setLang] = useState("en-IN");
  const [mode, setMode] = useState<"ready" | "listening" | "speaking">("ready");
  const [notice, setNotice] = useState("");

  useEffect(() => () => {
    mic.current?.dispose();
    if (speech.current) {
      speech.current = null;
      window.speechSynthesis?.cancel();
    }
  }, []);

  function record() {
    if (mode === "listening") {
      mic.current?.stop();
      return;
    }
    setNotice("");
    setMode("listening");
    mic.current = listen(window, lang, (text, error) => {
      if (text) onText(text);
      setMode("ready");
      setNotice(error || "Review the text, then press Send.");
    });
  }

  function speak() {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) {
      setNotice("Read aloud is unavailable in this browser.");
      return;
    }
    if (speech.current) {
      speech.current = null;
      synth.cancel();
      setMode("ready");
      return;
    }
    const text = reply.split(" Order ID:")[0];
    const line = new SpeechSynthesisUtterance(text);
    line.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : lang;
    const voice = synth.getVoices().find(v => v.lang === line.lang);
    if (voice) line.voice = voice;
    speech.current = line;
    function finish(error = "") {
      if (speech.current !== line) return;
      speech.current = null;
      setMode("ready");
      setNotice(error);
    }
    line.onend = () => finish();
    line.onerror = () => finish("Playback failed. Try another language.");
    setMode("speaking");
    setNotice("");
    synth.speak(line);
  }

  return <div className="voice flex flex-wrap items-center gap-3 px-5 pb-4 text-xs">
    <select aria-label="Voice language" className="rounded-lg border border-green-950/20 p-2"
      value={lang} onChange={e => setLang(e.target.value)} disabled={mode !== "ready"}>
      <option value="en-IN">English (India)</option>
      <option value="hi-IN">हिन्दी (Hindi)</option>
    </select>
    <button type="button" className="cursor-pointer font-bold text-orange-800 disabled:opacity-50"
      disabled={mode !== "listening" && (disabled || mode === "speaking")} onClick={record}>
      <Icon name="mic"/>{mode === "listening" ? "Stop listening" : "Record voice"}
    </button>
    {reply && <button type="button" className="cursor-pointer font-bold disabled:opacity-50"
      disabled={mode !== "speaking" && (disabled || mode === "listening")} onClick={speak}>
      {mode === "speaking" ? "Stop playback" : "Read aloud"}
    </button>}
    <span role="status">{mode === "listening" ? "Listening…" : notice || "Up to 20 seconds"}</span>
  </div>;
}
