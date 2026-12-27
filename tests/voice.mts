import assert from "node:assert/strict";
import { listen } from "../src/app/chat/browser-speech.ts";

class FakeMic {
  lang = "";
  continuous = false;
  interimResults = false;
  onresult!: (event: { results: SpeechRecognitionResultList }) => void;
  onend!: () => void;
  onerror!: (event: { error: string }) => void;
  start() { instances.push(this); }
  stop() { this.onend(); }
  abort() { this.onerror({ error: "aborted" }); }
}

const instances: FakeMic[] = [];
type Browser = Parameters<typeof listen>[0];
const chrome = { webkitSpeechRecognition: FakeMic } as unknown as Browser;
const standard = { SpeechRecognition: FakeMic } as unknown as Browser;
const completed: string[] = [];
const finish = (text: string, problem: string) => { completed.push(text || problem); };

listen(chrome, "hi-IN", finish);
assert.equal(instances[0].lang, "hi-IN");
instances[0].onresult({ results: [[{ transcript: "एक डोसा" }]] as unknown as SpeechRecognitionResultList });
instances[0].onend();
assert.deepEqual(completed, ["एक डोसा"]);
listen(standard, "en-IN", finish);
assert.equal(instances[1].lang, "en-IN");
instances[1].onerror({ error: "not-allowed" });
assert.match(completed[1], /Allow microphone/);
listen({} as Browser, "en-IN", finish);
assert.match(completed[2], /unavailable/);
listen(chrome, "en-IN", finish)?.stop();
assert.match(completed[3], /No speech/);
listen(chrome, "en-IN", finish)?.dispose();
assert.equal(completed.length, 4);
console.log("Passed browser voice checks using simulated speech events.");
