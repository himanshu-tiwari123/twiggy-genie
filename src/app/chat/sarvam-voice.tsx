"use client";

import { useEffect, useRef, useState } from "react";

export function SarvamVoice({ reply, onText, disabled }: {
  reply: string; onText: (text: string) => void; disabled: boolean;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"ready" | "waiting" | "recording" | "playing">("ready");
  const [notice, setNotice] = useState("");

  useEffect(() => () => {
    const mic = recorder.current;
    if (mic) {
      mic.onstop = null;
      mic.stream.getTracks().forEach(track => track.stop());
    }
    const audio = player.current;
    if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); }
    window.speechSynthesis?.cancel();
  }, []);

  async function record() {
    if (state === "recording") { recorder.current?.stop(); return; }
    setNotice("");
    setState("waiting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mic = new MediaRecorder(stream);
      recorder.current = mic;
      const parts: Blob[] = [];
      mic.ondataavailable = event => parts.push(event.data);
      const timer = setTimeout(() => { if (mic.state === "recording") mic.stop(); }, 20000);
      mic.onstop = async () => {
        clearTimeout(timer);
        mic.stream.getTracks().forEach(track => track.stop());
        setState("waiting");
        const format = mic.mimeType.split(";")[0];
        const form = new FormData();
        form.set("file", new Blob(parts, { type:format }), "voice." + format.split("/")[1]);
        try {
          const response = await fetch("/api/voice", { method:"POST", body:form });
          const data = await response.json();
          if (!data.transcript) {
            setNotice(data.error || "No speech detected. Please try again.");
            return;
          }
          onText(data.transcript);
          setNotice("Check the transcript before sending.");
        } catch { setNotice("Couldn’t transcribe. Try typing instead."); }
        finally { setState("ready"); }
      };
      mic.start();
      setState("recording");
    } catch {
      stream?.getTracks().forEach(t => t.stop());
      setState("ready");
      setNotice("Microphone unavailable. Check permission or type instead.");
    }
  }

  async function speak() {
    if (state === "playing") {
      player.current?.pause();
      window.speechSynthesis?.cancel();
      setState("ready");
      return;
    }
    setNotice("");
    setState("waiting");
    const text = reply.split(" Order ID:")[0].slice(0,1200);
    try {
      const response = await fetch("/api/voice", {
        method:"POST", headers: { "Content-Type":"application/json" }, body:JSON.stringify({ text }),
      });
      if (!response.ok) throw new Error();
      if (player.current) URL.revokeObjectURL(player.current.src);
      const audio = new Audio(URL.createObjectURL(await response.blob()));
      player.current = audio;
      audio.onended = audio.onerror = () => setState("ready");
      await audio.play();
      setState("playing");
    } catch {
      if (!window.speechSynthesis) { setNotice("Playback unavailable."); setState("ready"); return; }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
      utterance.onend = utterance.onerror = () => setState("ready");
      setState("playing");
      window.speechSynthesis.speak(utterance);
    }
  }

  return <div className="flex flex-wrap items-center gap-3 px-5 pb-4 text-xs">
    <button className="cursor-pointer font-bold text-orange-800 disabled:opacity-50"
      disabled={state !== "recording" && (disabled || state !== "ready")} onClick={record}>
      {state === "recording" ? "● Stop recording" : "Record voice"}
    </button>
    {reply && <button className="cursor-pointer font-bold disabled:opacity-50"
      disabled={disabled || state === "recording" || state === "waiting"} onClick={speak}>
      {state === "playing" ? "Stop playback" : "Read aloud"}
    </button>}
    <span role="status">{state === "waiting" ? "Working…" : notice || "Voice uses Sarvam · 20s max"}</span>
  </div>;
}
