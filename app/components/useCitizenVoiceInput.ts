"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Language = "bn" | "en";
type AudioContextWindow = Window & { webkitAudioContext?: typeof AudioContext };

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;
type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

const message = (lang: Language, bn: string, en: string) => (lang === "bn" ? bn : en);
const maxRecordingMs = 45_000;
const targetSampleRate = 16_000;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as SpeechWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function createWavBlob(chunks: Float32Array[], inputSampleRate: number): Blob {
  const targetRate = Math.min(targetSampleRate, inputSampleRate);
  const inputLength = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const input = new Float32Array(inputLength);
  let offset = 0;
  for (const chunk of chunks) {
    input.set(chunk, offset);
    offset += chunk.length;
  }

  const ratio = inputSampleRate / targetRate;
  const outputLength = Math.floor(inputLength / ratio);
  const dataLength = outputLength * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const writeText = (position: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(position + index, value.charCodeAt(index));
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataLength, true);

  for (let outputIndex = 0; outputIndex < outputLength; outputIndex += 1) {
    const start = Math.floor(outputIndex * ratio);
    const end = Math.min(inputLength, Math.floor((outputIndex + 1) * ratio));
    let total = 0;
    for (let inputIndex = start; inputIndex < end; inputIndex += 1) total += input[inputIndex];
    const sample = Math.max(-1, Math.min(1, total / Math.max(1, end - start)));
    view.setInt16(44 + outputIndex * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

async function normalizeToWavBlob(audio: Blob): Promise<Blob> {
  if (audio.type.includes("wav")) return audio;
  const AudioContextConstructor = window.AudioContext ?? (window as AudioContextWindow).webkitAudioContext;
  if (!AudioContextConstructor) return audio;

  const ctx = new AudioContextConstructor();
  try {
    const arrayBuffer = await audio.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const channelCount = decoded.numberOfChannels;
    const length = decoded.length;
    const mono = new Float32Array(length);
    for (let c = 0; c < channelCount; c += 1) {
      const chData = decoded.getChannelData(c);
      for (let i = 0; i < length; i += 1) mono[i] += chData[i] / channelCount;
    }
    return createWavBlob([mono], decoded.sampleRate);
  } catch {
    return audio;
  } finally {
    if (ctx.state !== "closed") await ctx.close().catch(() => undefined);
  }
}

export function useCitizenVoiceInput(language: Language, onTranscript: (text: string) => void) {
  const [overrideVoiceLang, setOverrideVoiceLang] = useState<Language | null>(null);
  const voiceLang: Language = overrideVoiceLang ?? language;
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [notice, setNotice] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const audioBuffersRef = useRef<Float32Array[]>([]);
  const audioSampleRateRef = useRef(targetSampleRate);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<number | null>(null);
  const startingRef = useRef(false);
  const discardRecordingRef = useRef(false);
  const generationRef = useRef(0);
  const serverSttAvailableRef = useRef<boolean | null>(null);
  const browserSpeechBlockedRef = useRef(false);
  const lastFinalIndexRef = useRef(-1);
  const speechHadResultRef = useRef(false);

  const languageRef = useRef(language);
  const voiceLangRef = useRef(voiceLang);
  const transcriptCallbackRef = useRef(onTranscript);

  useEffect(() => {
    languageRef.current = language;
    voiceLangRef.current = voiceLang;
    transcriptCallbackRef.current = onTranscript;
  }, [language, voiceLang, onTranscript]);

  // Probe server STT availability once on mount so SpeechRecognition can start synchronously when needed
  useEffect(() => {
    let cancelled = false;
    fetch("/api/citizen-transcribe", { method: "GET", cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ available?: boolean }>) : null))
      .then((data) => {
        if (!cancelled && data && typeof data.available === "boolean") {
          serverSttAvailableRef.current = data.available;
        }
      })
      .catch(() => {
        if (!cancelled) serverSttAvailableRef.current = false;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const clearStopTimer = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
  }, []);

  const transcribeRecording = useCallback(async (rawAudio: Blob) => {
    if (rawAudio.size < 256) {
      setNotice(message(languageRef.current, "কোনো কথা রেকর্ড হয়নি। আবার চেষ্টা করুন।", "No audio was recorded. Please try again."));
      return;
    }
    setIsTranscribing(true);
    setNotice(message(languageRef.current, "কথা লিখে নেওয়া হচ্ছে...", "Transcribing your speech..."));

    const audio = await normalizeToWavBlob(rawAudio);
    const formData = new FormData();
    const extension = audio.type.includes("wav") ? "wav"
      : audio.type.includes("mp4") ? "mp4"
        : audio.type.includes("ogg") ? "ogg"
          : audio.type.includes("mpeg") || audio.type.includes("mp3") ? "mp3" : "webm";
    formData.append("file", audio, `citizen-question.${extension}`);
    // Do not force a strict single language on Whisper unless user explicitly overrode it; Whisper auto-detects Bangla/English
    if (voiceLangRef.current) {
      formData.append("language", voiceLangRef.current);
    }

    try {
      const response = await fetch("/api/citizen-transcribe", { method: "POST", body: formData, cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as { text?: string; code?: string };

      if (!response.ok || !payload.text?.trim()) {
        const canUseBrowserSpeech = Boolean(getSpeechRecognitionCtor());
        const isServerFallbackCode =
          payload.code === "not_configured" ||
          payload.code === "provider_key_invalid" ||
          payload.code === "provider_access_denied" ||
          payload.code === "free_quota_exceeded" ||
          payload.code === "provider_unavailable";

        if (isServerFallbackCode && canUseBrowserSpeech) {
          serverSttAvailableRef.current = false;
          setNotice(
            message(
              languageRef.current,
              "সরাসরি ব্রাউজার ভয়েস চালু করা হয়েছে — কথা বলতে আবার মাইক চাপুন।",
              "Switched to instant browser voice — tap the mic again to speak."
            )
          );
          return;
        }

        if (payload.code === "empty_transcription") {
          setNotice(
            message(
              languageRef.current,
              "কোনো কথা শোনা যায়নি। মাইক্রোফোনের কাছে স্পষ্ট করে আবার বলুন।",
              "No speech detected. Please speak clearly near your microphone."
            )
          );
          return;
        }
        if (payload.code === "provider_key_invalid") {
          throw new Error(message(languageRef.current, "AI স্পিচ কী সঠিক নয়।", "Speech API key is invalid."));
        }
        if (payload.code === "free_quota_exceeded") {
          throw new Error(message(languageRef.current, "দৈনিক বিনামূল্যের ভয়েস সীমা পূর্ণ হয়েছে।", "Daily free speech quota reached."));
        }
        if (payload.code === "rate_limited" || payload.code === "provider_rate_limited") {
          throw new Error(message(languageRef.current, "অনেক অনুরোধ এসেছে। একটু পরে আবার চেষ্টা করুন।", "Too many requests. Please try again shortly."));
        }
        if (payload.code === "not_configured") {
          throw new Error(message(languageRef.current, "এই ব্রাউজারে সরাসরি ভয়েস নেই; Chrome বা Edge ব্যবহার করুন।", "Use Chrome, Edge, or Safari for instant voice input."));
        }
        if (payload.code === "audio_too_large") {
          throw new Error(message(languageRef.current, "রেকর্ডিংটি অনেক বড়। ৪৫ সেকেন্ডের মধ্যে বলুন।", "The recording is too large. Please keep it under 45 seconds."));
        }
        throw new Error(message(languageRef.current, "কথা বোঝা যায়নি। আবার চেষ্টা করুন।", "Could not transcribe the audio. Please try again."));
      }

      transcriptCallbackRef.current(payload.text.trim());
      setNotice(message(languageRef.current, "কথা লিখে দেওয়া হয়েছে। পাঠানোর আগে দেখে নিন।", "Speech added. Review it before sending."));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : message(languageRef.current, "ভয়েস ইনপুটে সমস্যা হয়েছে। আবার চেষ্টা করুন।", "Voice input failed. Please try again."));
    } finally {
      setIsTranscribing(false);
    }
  }, []);

  const finishWebAudioRecording = useCallback(() => {
    clearStopTimer();
    const processor = audioProcessorRef.current;
    if (!processor) return;

    processor.onaudioprocess = null;
    processor.disconnect();
    audioSourceRef.current?.disconnect();
    silentGainRef.current?.disconnect();
    audioProcessorRef.current = null;
    audioSourceRef.current = null;
    silentGainRef.current = null;

    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);

    const stream = streamRef.current;
    streamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    setIsRecording(false);
    const chunks = audioBuffersRef.current;
    audioBuffersRef.current = [];
    if (discardRecordingRef.current) return;

    const audio = createWavBlob(chunks, audioSampleRateRef.current);
    void transcribeRecording(audio);
  }, [clearStopTimer, transcribeRecording]);

  const stopRecording = useCallback(() => {
    clearStopTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      return;
    }
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
      return;
    }
    if (audioProcessorRef.current) finishWebAudioRecording();
  }, [clearStopTimer, finishWebAudioRecording]);

  const scheduleRecordingLimit = useCallback(() => {
    clearStopTimer();
    stopTimerRef.current = window.setTimeout(() => {
      stopRecording();
    }, maxRecordingMs);
  }, [clearStopTimer, stopRecording]);

  const startBrowserSpeechRecognition = useCallback((): boolean => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;

    try {
      const recognition = new Ctor();
      const targetVoiceLang = voiceLangRef.current === "bn" ? "bn-BD" : "en-US";
      const isMobile = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      recognition.lang = targetVoiceLang;
      recognition.continuous = !isMobile;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      lastFinalIndexRef.current = -1;
      speechHadResultRef.current = false;
      discardRecordingRef.current = false;
      recognitionRef.current = recognition;

      recognition.onresult = (event) => {
        let newFinalText = "";
        let interimText = "";
        for (let i = Math.max(0, event.resultIndex); i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript?.trim() ?? "";
          if (!text) continue;
          if (result.isFinal) {
            if (i > lastFinalIndexRef.current) {
              lastFinalIndexRef.current = i;
              newFinalText = newFinalText ? `${newFinalText} ${text}` : text;
            }
          } else {
            interimText = interimText ? `${interimText} ${text}` : text;
          }
        }

        if (newFinalText) {
          speechHadResultRef.current = true;
          transcriptCallbackRef.current(newFinalText);
        }

        if (interimText) {
          setNotice(
            message(
              languageRef.current,
              `শোনা হচ্ছে: ${interimText}`,
              `Listening: ${interimText}`
            )
          );
        } else if (newFinalText) {
          setNotice(
            message(
              languageRef.current,
              "কথা যোগ হয়েছে; আরও বলুন অথবা শেষ করতে মাইক চাপুন।",
              "Speech added. Keep speaking or tap the mic to stop."
            )
          );
        }
      };

      recognition.onerror = (event) => {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        clearStopTimer();
        setIsRecording(false);

        if (discardRecordingRef.current || event.error === "aborted") return;

        if (event.error === "network" || event.error === "service-not-allowed") {
          browserSpeechBlockedRef.current = true;
          if (serverSttAvailableRef.current === true) {
            setNotice(
              message(
                languageRef.current,
                "সার্ভার ভয়েস মোড চালু করা হয়েছে — কথা বলতে আবার মাইক চাপুন।",
                "Switched to server audio mode — tap the mic again to record."
              )
            );
          } else {
            setNotice(
              message(
                languageRef.current,
                "ব্রাউজার ভয়েস নেটওয়ার্ক সংযোগ ব্যর্থ হয়েছে। Chrome বা Edge ব্যবহার করে দেখুন।",
                "Browser speech service unavailable here. Try Chrome, Edge, or Safari."
              )
            );
          }
        } else if (event.error === "not-allowed") {
          setNotice(
            message(
              languageRef.current,
              "মাইক্রোফোনের অনুমতি দিন এবং HTTPS বা localhost-এ ব্যবহার করুন।",
              "Allow microphone access in your browser and try again."
            )
          );
        } else if (event.error === "no-speech") {
          setNotice(
            message(
              languageRef.current,
              "কোনো কথা শোনা যায়নি। মাইক চেপে আবার স্পষ্ট করে বলুন।",
              "No speech detected. Tap the mic and speak clearly."
            )
          );
        } else if (event.error === "audio-capture") {
          setNotice(
            message(
              languageRef.current,
              "কোনো মাইক্রোফোন পাওয়া যায়নি বা অন্য অ্যাপ ব্যবহার করছে।",
              "No microphone detected or it is busy in another app."
            )
          );
        } else {
          setNotice(
            message(
              languageRef.current,
              "ভয়েস ইনপুটে সমস্যা হয়েছে। আবার চেষ্টা করুন।",
              "Voice input error. Please try again."
            )
          );
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        clearStopTimer();
        setIsRecording(false);
        if (!discardRecordingRef.current && speechHadResultRef.current) {
          setNotice(
            message(
              languageRef.current,
              "কথা লিখে দেওয়া হয়েছে। পাঠানোর আগে দেখে নিন।",
              "Speech added. Review it before sending."
            )
          );
        }
      };

      recognition.start();
      setIsRecording(true);
      setNotice(
        voiceLangRef.current === "bn"
          ? message(languageRef.current, "বাংলায় বলুন (BN); শেষ হলে মাইক চাপুন।", "Speak in Bangla (BN), then tap the mic to finish.")
          : message(languageRef.current, "ইংরেজিতে বলুন (EN); শেষ হলে মাইক চাপুন।", "Speak in English (EN), then tap the mic to finish.")
      );
      scheduleRecordingLimit();
      return true;
    } catch {
      recognitionRef.current = null;
      return false;
    }
  }, [clearStopTimer, scheduleRecordingLimit]);

  const startWebAudioRecording = useCallback(async (stream: MediaStream, generation: number) => {
    const AudioContextConstructor = window.AudioContext ?? (window as AudioContextWindow).webkitAudioContext;
    if (!AudioContextConstructor) return false;

    const context = new AudioContextConstructor();
    try {
      await context.resume();
      if (generation !== generationRef.current) {
        await context.close();
        return false;
      }

      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const silentGain = context.createGain();
      silentGain.gain.value = 0;
      audioBuffersRef.current = [];
      audioSampleRateRef.current = context.sampleRate;
      processor.onaudioprocess = (event) => {
        const channel = event.inputBuffer.getChannelData(0);
        audioBuffersRef.current.push(new Float32Array(channel));
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(context.destination);
      audioContextRef.current = context;
      audioSourceRef.current = source;
      audioProcessorRef.current = processor;
      silentGainRef.current = silentGain;
      setIsRecording(true);
      setNotice(message(languageRef.current, "বাংলা বা ইংরেজিতে বলুন; শেষ হলে মাইক চাপুন।", "Speak in Bangla or English, then tap the mic to finish."));
      scheduleRecordingLimit();
      return true;
    } catch {
      if (context.state !== "closed") await context.close().catch(() => undefined);
      return false;
    }
  }, [scheduleRecordingLimit]);

  const cancel = useCallback(() => {
    generationRef.current += 1;
    startingRef.current = false;
    discardRecordingRef.current = true;
    clearStopTimer();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder?.state === "recording") recorder.stop();

    const processor = audioProcessorRef.current;
    if (processor) {
      processor.onaudioprocess = null;
      processor.disconnect();
    }
    audioSourceRef.current?.disconnect();
    silentGainRef.current?.disconnect();
    audioProcessorRef.current = null;
    audioSourceRef.current = null;
    silentGainRef.current = null;
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    chunksRef.current = [];
    audioBuffersRef.current = [];
    setIsRecording(false);
  }, [clearStopTimer]);

  const toggle = useCallback(async () => {
    if (isTranscribing || startingRef.current) return;
    if (recognitionRef.current || recorderRef.current?.state === "recording" || audioProcessorRef.current) {
      stopRecording();
      return;
    }

    if (typeof window === "undefined" || !window.isSecureContext) {
      setNotice(message(languageRef.current, "মাইক্রোফোনের জন্য HTTPS বা localhost-এ সাইট খুলে অনুমতি দিন।", "Microphone access requires HTTPS (or localhost) and browser permission."));
      return;
    }

    // Use instant browser Web Speech API (Bangla bn-BD / English en-US) when available & not blocked,
    // and seamlessly fall back to server Whisper (16kHz WAV) on unsupported/blocked browsers.
    const canUseBrowserSpeech = Boolean(getSpeechRecognitionCtor()) && !browserSpeechBlockedRef.current;
    if (canUseBrowserSpeech) {
      if (startBrowserSpeechRecognition()) return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      if (canUseBrowserSpeech && startBrowserSpeechRecognition()) return;
      setNotice(message(languageRef.current, "এই ব্রাউজারে অডিও রেকর্ডিং নেই। আপডেট করা Chrome, Edge বা Safari ব্যবহার করুন।", "Audio recording is unavailable in this browser. Use Chrome, Edge, or Safari."));
      return;
    }

    startingRef.current = true;
    const generation = generationRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      discardRecordingRef.current = false;

      if (typeof MediaRecorder !== "undefined") {
        try {
          const preferredMimeType = typeof MediaRecorder.isTypeSupported === "function"
            ? ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type))
            : undefined;
          const recorder = preferredMimeType ? new MediaRecorder(stream, { mimeType: preferredMimeType }) : new MediaRecorder(stream);
          const recordingGeneration = generationRef.current;
          chunksRef.current = [];
          recorderRef.current = recorder;
          recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
          recorder.onerror = () => setNotice(message(languageRef.current, "রেকর্ডিংয়ে সমস্যা হয়েছে। আবার চেষ্টা করুন।", "Recording failed. Please try again."));
          recorder.onstop = () => {
            const audio = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
            chunksRef.current = [];
            if (recorderRef.current === recorder) recorderRef.current = null;
            stream.getTracks().forEach((track) => track.stop());
            if (streamRef.current === stream) streamRef.current = null;
            setIsRecording(false);
            if (!discardRecordingRef.current && recordingGeneration === generationRef.current) void transcribeRecording(audio);
          };
          recorder.start(250);
          setIsRecording(true);
          setNotice(message(languageRef.current, "বাংলা বা ইংরেজিতে বলুন; শেষ হলে মাইক চাপুন।", "Speak in Bangla or English, then tap the mic to finish."));
          scheduleRecordingLimit();
          return;
        } catch {
          recorderRef.current = null;
        }
      }

      if (await startWebAudioRecording(stream, generation)) return;
      stream.getTracks().forEach((track) => track.stop());
      if (streamRef.current === stream) streamRef.current = null;
      setNotice(message(languageRef.current, "এই ব্রাউজারে অডিও রেকর্ডিং চালু হয়নি। Chrome বা Safari আপডেট করে আবার চেষ্টা করুন।", "This browser could not start audio recording. Update Chrome or Safari and try again."));
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const errorName = error instanceof Error ? error.name : "";
      if (errorName === "NotAllowedError" || errorName === "SecurityError") {
        setNotice(message(languageRef.current, "এই সাইটের মাইক্রোফোন অনুমতি দিন এবং HTTPS-এ আবার চেষ্টা করুন।", "Allow microphone access for this site and try again over HTTPS."));
      } else if (errorName === "NotFoundError") {
        setNotice(message(languageRef.current, "কোনো মাইক্রোফোন পাওয়া যায়নি।", "No microphone was found."));
      } else if (errorName === "NotReadableError" || errorName === "AbortError") {
        setNotice(message(languageRef.current, "মাইক্রোফোন অন্য অ্যাপে ব্যবহৃত হতে পারে। সেটি বন্ধ করে আবার চেষ্টা করুন।", "The microphone may be in use by another app. Close it and try again."));
      } else {
        setNotice(message(languageRef.current, "মাইক্রোফোন চালু করা যায়নি। অনুমতি ও ব্রাউজার সেটিং পরীক্ষা করুন।", "Could not start the microphone. Check browser permissions and settings."));
      }
    } finally {
      startingRef.current = false;
    }
  }, [isTranscribing, scheduleRecordingLimit, startBrowserSpeechRecognition, startWebAudioRecording, stopRecording, transcribeRecording]);

  const toggleVoiceLang = useCallback(() => {
    setOverrideVoiceLang((current) => ((current ?? languageRef.current) === "bn" ? "en" : "bn"));
  }, []);

  useEffect(() => () => {
    generationRef.current += 1;
    discardRecordingRef.current = true;
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    if (audioProcessorRef.current) {
      audioProcessorRef.current.onaudioprocess = null;
      audioProcessorRef.current.disconnect();
    }
    audioSourceRef.current?.disconnect();
    silentGainRef.current?.disconnect();
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      void audioContextRef.current.close().catch(() => undefined);
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  return {
    isRecording,
    isTranscribing,
    notice,
    setNotice,
    voiceLang,
    toggleVoiceLang,
    toggle,
    stop: stopRecording,
    cancel,
  };
}
