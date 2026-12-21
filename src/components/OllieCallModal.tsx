import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  GoogleGenAI,
  Modality,
  LiveServerMessage,
  ThinkingLevel,
} from '@google/genai';
import { resolveApiUrl } from '../lib/apiBase';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  Delete,
  MessageSquareText,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  RotateCcw,
  Volume1,
  Volume2,
  X,
} from 'lucide-react';
import { StudyCourse } from '../types/study';
import { AnimatedScholarOwl } from './MascotOllie';

interface OllieCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  course: StudyCourse;
}

interface OllieCallScreenProps {
  onClose: () => void;
  course: StudyCourse;
}

interface ChatMessage {
  sender: 'ollie' | 'user';
  text: string;
  time: string;
}

const MASCOT_IMAGE = '/assets/aistudio/1001018692-Picsart-AiImageEnhancer_e0b5f8b7.jpg';
const GEMINI_LIVE_MODELS = [
  'gemini-3.8-live',
  'gemini-3.8-live-extended-thinking',
] as const;
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

export function hasReachedChapterSummit(course: StudyCourse): boolean {
  const lessons = [...(course.gamifiedCourse?.lessons || [])].sort(
    (a, b) => a.order - b.order
  );
  if (!course.gamifiedCourse?.enabled || lessons.length === 0) return false;
  const completed = new Set(course.completedLessonIds || []);
  if (completed.size === 0) return false;
  const summitLesson =
    lessons.find((l) => l.type === 'boss') || lessons[lessons.length - 1];
  return completed.has(summitLesson.id);
}

// Inline AudioWorklet processor to capture raw Float32 mic frames off the main thread
const MIC_WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(new Float32Array(input[0]));
    }
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;

function downsampleFloat32(
  buffer: Float32Array,
  sourceRate: number,
  targetRate: number
): Float32Array {
  if (sourceRate === targetRate) return buffer;
  const ratio = sourceRate / targetRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(low + 1, buffer.length - 1);
    const frac = srcIdx - low;
    result[i] = buffer[low] * (1 - frac) + buffer[high] * frac;
  }
  return result;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / 32768;
  }
  return float32;
}

function buildSystemInstruction(course: StudyCourse): string {
  const concepts = (course.keyConcepts || [])
    .map((c: any) =>
      typeof c === 'string' ? c : c?.title || c?.term || JSON.stringify(c)
    )
    .join(', ');

  return [
    `You are Ollie, a warm, encouraging scholar owl study coach.`,
    `The student just completed lessons and reached the summit on the chapter "${course.title}" (Subject: ${course.subject}).`,
    course.summary?.overview ? `Chapter overview: ${course.summary.overview}` : '',
    concepts ? `Key concepts: ${concepts}` : '',
    course.studyGuide
      ? `Study guide context: ${JSON.stringify(course.studyGuide)}`
      : '',
    `Strictly discuss ONLY the chapter "${course.title}" (${course.subject}). If the student asks about unrelated subjects or different chapters, kindly remind them this voice call is dedicated strictly to "${course.title}" and steer back to it.`,
    `Keep your spoken responses concise, conversational, and natural for a live voice call.`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function resolveGeminiLiveToken(chapterTitle: string): Promise<string> {
  const res = await fetch(resolveApiUrl('/api/gemini-live-token'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chapterTitle }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    throw new Error(
      data?.error || 'Could not initialize Gemini Live voice session.'
    );
  }
  return String(data.token);
}

/**
 * Safe, deterministic arithmetic evaluator (+, -, *, /, %) without eval/Function.
 */
function evaluateSafeArithmetic(rawExpr: string): string {
  const sanitized = rawExpr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
  if (!sanitized) return '0';

  const tokens: string[] = [];
  let i = 0;
  while (i < sanitized.length) {
    const ch = sanitized[i];
    if (ch === ' ') {
      i++;
      continue;
    }
    if (
      (ch >= '0' && ch <= '9') ||
      ch === '.' ||
      (ch === '-' && (tokens.length === 0 || '+-*/%'.includes(tokens[tokens.length - 1])))
    ) {
      let numStr = ch;
      i++;
      while (i < sanitized.length && ((sanitized[i] >= '0' && sanitized[i] <= '9') || sanitized[i] === '.')) {
        numStr += sanitized[i];
        i++;
      }
      tokens.push(numStr);
      continue;
    }
    if ('+-*/%'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    return 'Error';
  }

  if (tokens.length === 0) return '0';
  if ('+-*/%'.includes(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  if (tokens.length === 0) return '0';

  const values: number[] = [];
  const ops: string[] = [];
  const precedence = (op: string) => (op === '*' || op === '/' || op === '%' ? 2 : 1);
  const applyOp = () => {
    const op = ops.pop();
    const b = values.pop();
    const a = values.pop();
    if (op === undefined || a === undefined || b === undefined) return false;
    if (op === '+') values.push(a + b);
    else if (op === '-') values.push(a - b);
    else if (op === '*') values.push(a * b);
    else if (op === '/') {
      if (b === 0) return false;
      values.push(a / b);
    } else if (op === '%') {
      if (b === 0) return false;
      values.push(a % b);
    }
    return true;
  };

  for (const tok of tokens) {
    if ('+-*/%'.includes(tok) && tok.length === 1) {
      while (ops.length > 0 && precedence(ops[ops.length - 1]) >= precedence(tok)) {
        if (!applyOp()) return 'Error';
      }
      ops.push(tok);
    } else {
      const parsed = Number(tok);
      if (!Number.isFinite(parsed)) return 'Error';
      values.push(parsed);
    }
  }

  while (ops.length > 0) {
    if (!applyOp()) return 'Error';
  }

  const finalVal = values[0];
  if (finalVal === undefined || !Number.isFinite(finalVal)) return 'Error';
  const rounded = Number(finalVal.toPrecision(10));
  return String(rounded);
}

type CallPanelTab = 'none' | 'calculator' | 'transcript' | 'notes';

export const OllieCallScreen: React.FC<OllieCallScreenProps> = ({
  onClose,
  course,
}) => {
  const isOpen = true;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [connectionState, setConnectionState] = useState<
    'idle' | 'connecting' | 'connected' | 'error'
  >('idle');
  const [statusNote, setStatusNote] = useState<string>('');
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isLoudSpeaker, setIsLoudSpeaker] = useState(false);
  const [isOnHold, setIsOnHold] = useState(false);
  const [isOllieSpeaking, setIsOllieSpeaking] = useState(false);
  const [callDurationSecs, setCallDurationSecs] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [portraitError, setPortraitError] = useState(false);
  const [activePanel, setActivePanel] = useState<CallPanelTab>('none');

  // In-call Calculator state
  const [calcExpr, setCalcExpr] = useState<string>('0');
  const [calcHistory, setCalcHistory] = useState<string>('');

  const isMicMutedRef = useRef(false);
  const isLoudSpeakerRef = useRef(false);
  const isOnHoldRef = useRef(false);
  const sessionRef = useRef<any>(null);
  const callTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Audio capture refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);

  // Audio playback refs
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const playbackGainRef = useRef<GainNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const summitUnlocked = hasReachedChapterSummit(course);

  const keyConceptChips = useMemo(
    () =>
      (course.keyConcepts || []).slice(0, 6).map((c: any) => ({
        title: typeof c === 'string' ? c : c?.title || c?.term || 'Concept',
        detail: typeof c === 'string' ? '' : c?.explanation || c?.summary || '',
      })),
    [course.keyConcepts]
  );

  // Sync microphone mute & Hold state
  useEffect(() => {
    const effectiveMicMuted = isMicMuted || isOnHold;
    isMicMutedRef.current = effectiveMicMuted;
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !effectiveMicMuted;
      });
    }
  }, [isMicMuted, isOnHold]);

  // Sync Loud Speaker vs normal voice-call audio routing/gain & Hold state
  useEffect(() => {
    isLoudSpeakerRef.current = isLoudSpeaker;
    isOnHoldRef.current = isOnHold;

    const ctx = playbackCtxRef.current;
    const gainNode = playbackGainRef.current;
    if (gainNode && ctx) {
      // Off = normal phone earpiece/voice-call level (audible, not muted); On = boosted loudspeaker level
      const targetGain = isOnHold ? 0 : isLoudSpeaker ? 2.0 : 0.6;
      gainNode.gain.setValueAtTime(targetGain, ctx.currentTime);
    }

    // Attempt hardware sink routing when supported by the browser (earpiece/communications vs main speaker)
    if (ctx && typeof (ctx as any).setSinkId === 'function' && navigator.mediaDevices?.enumerateDevices) {
      void (async () => {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const outputs = devices.filter((d) => d.kind === 'audiooutput');
          if (outputs.length === 0) return;

          if (isLoudSpeaker) {
            const mainSpeaker =
              outputs.find((d) => /speaker/i.test(d.label) && !/earpiece|receiver/i.test(d.label)) ||
              outputs.find((d) => d.deviceId === 'default');
            if (mainSpeaker) {
              await (ctx as any).setSinkId(mainSpeaker.deviceId);
            }
          } else {
            const earpieceOrComm =
              outputs.find((d) => /earpiece|receiver|handset|communications/i.test(d.label)) ||
              outputs.find((d) => d.deviceId === 'communications') ||
              outputs.find((d) => d.deviceId === 'default');
            if (earpieceOrComm) {
              await (ctx as any).setSinkId(earpieceOrComm.deviceId);
            }
          }
        } catch {
          // Browsers without sink switching still apply normal vs loud speaker gain smoothly
        }
      })();
    }
  }, [isLoudSpeaker, isOnHold]);

  useEffect(() => {
    if (activePanel === 'transcript') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activePanel]);

  const stopAllPlayback = useCallback(() => {
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
      } catch {
        // Ignore already-stopped sources
      }
    });
    activeSourcesRef.current.clear();
    nextPlayTimeRef.current = 0;
    setIsOllieSpeaking(false);
  }, []);

  const cleanupCall = useCallback(() => {
    if (callTimerRef.current !== null) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }

    stopAllPlayback();

    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close();
      captureCtxRef.current = null;
    }
    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close();
      playbackCtxRef.current = null;
    }
    playbackGainRef.current = null;

    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {
        // Ignore close errors
      }
      sessionRef.current = null;
    }

    setConnectionState('idle');
    setIsOllieSpeaking(false);
    setIsOnHold(false);
  }, [stopAllPlayback]);

  const schedulePcmPlayback = useCallback((base64Data: string) => {
    const ctx = playbackCtxRef.current;
    const gainNode = playbackGainRef.current;
    if (!ctx || !gainNode) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const float32 = base64Pcm16ToFloat32(base64Data);
    if (float32.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
    audioBuffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gainNode);

    const startTime = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    source.start(startTime);
    nextPlayTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setIsOllieSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsOllieSpeaking(false);
      }
    };
  }, []);

  const appendOrUpdateTranscript = useCallback(
    (sender: 'ollie' | 'user', deltaText: string) => {
      if (!deltaText) return;
      const now = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.sender === sender) {
          const updated = [...prev];
          updated[updated.length - 1] = {
            ...last,
            text: last.text + deltaText,
            time: now,
          };
          return updated;
        }
        return [...prev, { sender, text: deltaText, time: now }];
      });
    },
    []
  );

  useEffect(() => {
    if (!isOpen || !summitUnlocked) {
      cleanupCall();
      return;
    }

    let cancelled = false;

    async function connectLiveModelWithFallback(
      model: (typeof GEMINI_LIVE_MODELS)[number],
      token: string
    ): Promise<any> {
      const ai = new GoogleGenAI({
        apiKey: token,
        httpOptions: { apiVersion: 'v1alpha' },
      });

      const liveConfig: any = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: 'Puck',
            },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(course) }],
        },
      };

      if (model === 'gemini-3.8-live-extended-thinking') {
        liveConfig.thinkingConfig = {
          thinkingLevel: ThinkingLevel.LOW,
        };
      }

      return new Promise((resolve, reject) => {
        let settled = false;
        let sessionReady = false;
        let candidateSession: any = null;
        let readinessTimer: number | null = null;

        const failAttempt = (reason: string) => {
          if (readinessTimer !== null) {
            window.clearTimeout(readinessTimer);
            readinessTimer = null;
          }
          if (!settled) {
            settled = true;
            try {
              candidateSession?.close();
            } catch {
              // ignore
            }
            reject(new Error(reason));
          }
        };

        const confirmReady = () => {
          if (readinessTimer !== null) {
            window.clearTimeout(readinessTimer);
            readinessTimer = null;
          }
          if (!settled && candidateSession) {
            settled = true;
            sessionReady = true;
            resolve(candidateSession);
          }
        };

        void ai.live
          .connect({
            model,
            config: liveConfig,
            callbacks: {
              onopen: () => {
                if (cancelled) return;
                readinessTimer = window.setTimeout(() => {
                  confirmReady();
                }, 1200);
              },
              onmessage: (message: LiveServerMessage) => {
                if (cancelled) return;
                if (!sessionReady) {
                  confirmReady();
                }

                const content = message.serverContent;
                if (!content) return;

                if (content.interrupted) {
                  stopAllPlayback();
                }

                if (content.modelTurn?.parts) {
                  for (const part of content.modelTurn.parts) {
                    if (part.inlineData?.data) {
                      schedulePcmPlayback(part.inlineData.data);
                    }
                  }
                }

                if (content.inputTranscription?.text) {
                  appendOrUpdateTranscript('user', content.inputTranscription.text);
                }
                if (content.outputTranscription?.text) {
                  appendOrUpdateTranscript(
                    'ollie',
                    content.outputTranscription.text
                  );
                }
              },
              onerror: (e: any) => {
                if (cancelled) return;
                const msg = e?.message || `Live connection error on ${model}.`;
                if (!sessionReady) {
                  failAttempt(msg);
                } else {
                  setConnectionState('error');
                  setStatusNote(msg);
                }
              },
              onclose: (evt: any) => {
                if (cancelled) return;
                const reason =
                  evt?.reason || `Live session closed (code ${evt?.code ?? 'unknown'}).`;
                if (!sessionReady) {
                  failAttempt(reason);
                } else {
                  setConnectionState('idle');
                  setStatusNote('Call ended.');
                }
              },
            },
          })
          .then((sess) => {
            candidateSession = sess;
            if (cancelled) {
              try {
                sess.close();
              } catch {
                // ignore
              }
              return;
            }
            if (sessionReady && !settled) {
              confirmReady();
            }
          })
          .catch((err: any) => {
            failAttempt(err?.message || `Failed to connect to ${model}.`);
          });
      });
    }

    async function startLiveSession() {
      setConnectionState('connecting');
      setStatusNote('Calling...');
      setMessages([]);
      setCallDurationSecs(0);
      setIsMicMuted(false);
      setIsLoudSpeaker(false);
      setIsOnHold(false);
      setActivePanel('none');

      try {
        // Initialize 24kHz playback AudioContext with compressor so Loud Speaker boosts cleanly without clipping
        const playbackCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
        const gainNode = playbackCtx.createGain();
        const compressor = playbackCtx.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.005;
        compressor.release.value = 0.15;

        gainNode.gain.value = isOnHoldRef.current ? 0 : isLoudSpeakerRef.current ? 2.0 : 0.6;
        gainNode.connect(compressor);
        compressor.connect(playbackCtx.destination);
        playbackCtxRef.current = playbackCtx;
        playbackGainRef.current = gainNode;

        // Request microphone access
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            sampleRate: INPUT_SAMPLE_RATE,
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = stream;

        let connectedSession: any = null;
        let lastLiveErr: Error | null = null;

        for (let i = 0; i < GEMINI_LIVE_MODELS.length; i++) {
          if (cancelled) return;
          const model = GEMINI_LIVE_MODELS[i];
          setStatusNote('Calling...');

          try {
            const token = await resolveGeminiLiveToken(course.title);
            if (cancelled) return;
            connectedSession = await connectLiveModelWithFallback(model, token);
            break;
          } catch (err: any) {
            lastLiveErr = err instanceof Error ? err : new Error(String(err));
            console.warn(`[OllieLive] ${model} failed, trying fallback:`, lastLiveErr.message);
          }
        }

        if (!connectedSession) {
          throw (
            lastLiveErr ||
            new Error('Unable to reach Ollie right now. Please try again.')
          );
        }

        if (cancelled) {
          connectedSession.close();
          return;
        }

        sessionRef.current = connectedSession;
        setConnectionState('connected');
        setStatusNote('Connected');

        callTimerRef.current = window.setInterval(() => {
          setCallDurationSecs((prev) => prev + 1);
        }, 1000);

        // Prompt Ollie to deliver an opening spoken greeting scoped to this chapter
        connectedSession.sendRealtimeInput({
          text: `Greet the student warmly on reaching the summit of "${course.title}" and ask what part of this chapter they would like to review.`,
        });

        // Stream 16kHz PCM mic audio to Gemini Live via AudioWorklet
        const captureCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
        captureCtxRef.current = captureCtx;

        const workletBlob = new Blob([MIC_WORKLET_CODE], {
          type: 'application/javascript',
        });
        const workletUrl = URL.createObjectURL(workletBlob);
        await captureCtx.audioWorklet.addModule(workletUrl);
        URL.revokeObjectURL(workletUrl);

        if (cancelled) return;

        const sourceNode = captureCtx.createMediaStreamSource(stream);
        const workletNode = new AudioWorkletNode(
          captureCtx,
          'pcm-capture-processor'
        );
        workletNodeRef.current = workletNode;

        workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
          if (isMicMutedRef.current || !sessionRef.current) return;
          const resampled = downsampleFloat32(
            event.data,
            captureCtx.sampleRate,
            INPUT_SAMPLE_RATE
          );
          const base64Pcm = float32ToPcm16Base64(resampled);
          sessionRef.current.sendRealtimeInput({
            audio: {
              data: base64Pcm,
              mimeType: `audio/pcm;rate=${INPUT_SAMPLE_RATE}`,
            },
          });
        };

        sourceNode.connect(workletNode);
        const silentGain = captureCtx.createGain();
        silentGain.gain.value = 0;
        workletNode.connect(silentGain);
        silentGain.connect(captureCtx.destination);
      } catch (err: any) {
        if (!cancelled) {
          setConnectionState('error');
          setStatusNote(
            err?.message || 'Unable to connect the call right now.'
          );
        }
      }
    }

    void startLiveSession();

    return () => {
      cancelled = true;
      cleanupCall();
    };
  }, [
    isOpen,
    summitUnlocked,
    course,
    retryCount,
    cleanupCall,
    schedulePcmPlayback,
    stopAllPlayback,
    appendOrUpdateTranscript,
  ]);

  function handleEndCall() {
    cleanupCall();
    onClose();
  }

  function handleTogglePanel(tab: CallPanelTab) {
    setActivePanel((curr) => (curr === tab ? 'none' : tab));
  }

  function handleCalcKey(key: string) {
    if (key === 'AC') {
      setCalcExpr('0');
      setCalcHistory('');
      return;
    }
    if (key === 'BACK') {
      setCalcExpr((prev) => {
        if (prev.length <= 1 || prev === 'Error') return '0';
        return prev.slice(0, -1);
      });
      return;
    }
    if (key === '=') {
      const result = evaluateSafeArithmetic(calcExpr);
      setCalcHistory(calcExpr);
      setCalcExpr(result);
      return;
    }
    const isOp = ['+', '−', '×', '÷', '%'].includes(key);
    setCalcExpr((prev) => {
      if (prev === 'Error') return isOp ? '0' : key;
      if (prev === '0' && !isOp && key !== '.') return key;
      const last = prev[prev.length - 1];
      if (isOp && ['+', '−', '×', '÷', '%'].includes(last)) {
        return prev.slice(0, -1) + key;
      }
      if (key === '.') {
        const parts = prev.split(/[+\−×÷%]/);
        const lastPart = parts[parts.length - 1] || '';
        if (lastPart.includes('.')) return prev;
      }
      return prev + key;
    });
  }

  const formatPhoneTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  };

  const isCalling = connectionState === 'idle' || connectionState === 'connecting';
  const isConnected = connectionState === 'connected';
  const isError = connectionState === 'error';
  const statusHeadline = isError
    ? 'Call Failed'
    : isConnected
    ? isOnHold
      ? `On Hold · ${formatPhoneTimer(callDurationSecs)}`
      : formatPhoneTimer(callDurationSecs)
    : 'Calling...';

  return (
    <div
      aria-label="Phone Call with Ollie"
      className="min-h-screen w-full relative bg-[#F8FAFC] bg-gradient-to-br from-[#ECFDF5] via-[#F0F9FF] to-[#FFFBEB] text-slate-900 flex flex-col overflow-x-hidden"
    >
      {/* Subtle opaque-safe ambient color accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-[#D1FAE5] opacity-60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-24 w-96 h-96 rounded-full bg-[#E0F2FE] opacity-70 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-[#FEF3C7] opacity-60 blur-3xl"
      />

      {/* Main Centered Phone Call Frame */}
      <div className="relative z-10 flex-1 w-full max-w-lg mx-auto px-5 sm:px-6 pt-5 pb-7 sm:py-8 flex flex-col justify-between min-h-0">
        {/* Top Navigation Row */}
        <header className="flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleEndCall}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-900 text-xs font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
            aria-label="Back to chapter"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <p className="text-xs font-medium text-slate-500 truncate text-right min-w-0">
            {course.subject} · {course.title}
          </p>
        </header>

        {/* Center Stage: Caller Profile OR Active In-Call Panel */}
        <div className="flex-1 min-h-0 flex flex-col justify-center py-5">
          {activePanel === 'none' ? (
            <div className="flex flex-col items-center text-center space-y-5 my-auto">
              {/* Ollie Portrait + Calling/Speaking Rings */}
              <div className="relative flex items-center justify-center">
                {(isCalling || (isConnected && isOllieSpeaking && !isOnHold)) && (
                  <>
                    <motion.span
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-full border-2 ${
                        isConnected ? 'border-emerald-400/60' : 'border-sky-400/55'
                      }`}
                      animate={{ scale: [1, 1.38], opacity: [0.65, 0] }}
                      transition={{
                        duration: isConnected ? 1.35 : 1.9,
                        repeat: Infinity,
                        ease: 'easeOut',
                      }}
                    />
                    <motion.span
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-full border-2 ${
                        isConnected ? 'border-emerald-300/50' : 'border-emerald-400/45'
                      }`}
                      animate={{ scale: [1, 1.6], opacity: [0.45, 0] }}
                      transition={{
                        duration: isConnected ? 1.35 : 1.9,
                        delay: 0.45,
                        repeat: Infinity,
                        ease: 'easeOut',
                      }}
                    />
                  </>
                )}

                <motion.div
                  animate={
                    isOllieSpeaking && isConnected && !isOnHold
                      ? { scale: [1, 1.045, 1] }
                      : { scale: 1 }
                  }
                  transition={{
                    duration: 0.9,
                    repeat: isOllieSpeaking && isConnected ? Infinity : 0,
                    ease: 'easeInOut',
                  }}
                  className={`relative w-36 h-36 sm:w-40 sm:h-40 rounded-full overflow-hidden border-4 shadow-xl bg-white ${
                    isError
                      ? 'border-rose-300'
                      : isConnected
                      ? 'border-white ring-4 ring-emerald-400/40'
                      : 'border-white ring-4 ring-sky-300/50'
                  }`}
                >
                  {!portraitError ? (
                    <img
                      src={MASCOT_IMAGE}
                      alt="Ollie"
                      referrerPolicy="no-referrer"
                      onError={() => setPortraitError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-emerald-50">
                      <AnimatedScholarOwl
                        mood={isOllieSpeaking ? 'cheering' : 'idle'}
                        isSpeaking={isOllieSpeaking}
                        sizeClassName="w-28 h-28"
                      />
                    </div>
                  )}
                </motion.div>
              </div>

              {/* Caller Name & Live Timer / Calling Indicator */}
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                  Ollie
                </h1>

                <p
                  className={`text-base sm:text-lg font-medium tabular-nums ${
                    isError
                      ? 'text-rose-600'
                      : isConnected
                      ? isOnHold
                        ? 'text-amber-700 font-mono'
                        : 'text-emerald-700 font-mono font-semibold'
                      : 'text-slate-500 animate-pulse'
                  }`}
                >
                  {statusHeadline}
                </p>

                <p className="text-xs text-slate-500 pt-0.5">
                  {isCalling
                    ? 'Connecting audio...'
                    : isError
                    ? statusNote
                    : isOnHold
                    ? 'Call paused · Tap Resume to continue'
                    : isMicMuted
                    ? 'Microphone muted'
                    : isOllieSpeaking
                    ? isLoudSpeaker
                      ? 'Ollie is speaking · Loud speaker'
                      : 'Ollie is speaking...'
                    : isLoudSpeaker
                    ? 'Listening · Loud speaker on'
                    : 'Listening'}
                </p>
              </div>

              {/* Retry Button when connection fails */}
              {isError && (
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="inline-flex items-center gap-2 px-5 min-h-[46px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Call Again</span>
                </button>
              )}
            </div>
          ) : (
            /* Compact Mini Header + Active Panel (Calculator / Transcript / Chapter Notes) */
            <div className="flex flex-col flex-1 min-h-[340px] max-h-[58vh] bg-white border border-slate-200 rounded-3xl shadow-md overflow-hidden">
              {/* Compact Call Strip */}
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={MASCOT_IMAGE}
                    alt="Ollie"
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border border-emerald-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-slate-900 truncate">
                      Ollie
                    </p>
                    <p className="text-[11px] font-mono text-emerald-700 tabular-nums">
                      {statusHeadline}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActivePanel('none')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Hide</span>
                </button>
              </div>

              {/* Panel Content */}
              {activePanel === 'calculator' && (
                <div className="flex-1 flex flex-col justify-between p-4 gap-3 overflow-y-auto bg-white">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-right">
                    <p className="text-xs font-mono text-slate-400 min-h-[16px] truncate">
                      {calcHistory || 'In-Call Calculator'}
                    </p>
                    <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums truncate mt-0.5">
                      {calcExpr}
                    </p>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'AC', tone: 'muted' },
                      { label: 'BACK', icon: true, tone: 'muted' },
                      { label: '%', tone: 'op' },
                      { label: '÷', tone: 'op' },
                      { label: '7', tone: 'num' },
                      { label: '8', tone: 'num' },
                      { label: '9', tone: 'num' },
                      { label: '×', tone: 'op' },
                      { label: '4', tone: 'num' },
                      { label: '5', tone: 'num' },
                      { label: '6', tone: 'num' },
                      { label: '−', tone: 'op' },
                      { label: '1', tone: 'num' },
                      { label: '2', tone: 'num' },
                      { label: '3', tone: 'num' },
                      { label: '+', tone: 'op' },
                      { label: '0', tone: 'num', span: true },
                      { label: '.', tone: 'num' },
                      { label: '=', tone: 'eq' },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => handleCalcKey(btn.label)}
                        aria-label={btn.label === 'BACK' ? 'Backspace' : btn.label}
                        className={`${
                          btn.span ? 'col-span-2' : ''
                        } min-h-[46px] rounded-2xl font-mono text-base font-bold flex items-center justify-center transition-colors cursor-pointer ${
                          btn.tone === 'eq'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                            : btn.tone === 'op'
                            ? 'bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800'
                            : btn.tone === 'muted'
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-900'
                        }`}
                      >
                        {btn.icon ? <Delete className="w-4 h-4" /> : btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activePanel === 'transcript' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
                  {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 space-y-1.5">
                      <MessageSquareText className="w-7 h-7 text-emerald-600/70" />
                      <p className="text-sm font-semibold text-slate-700">
                        Live Call Captions
                      </p>
                      <p className="text-xs text-slate-500">
                        Start speaking and your live voice conversation with Ollie will appear here.
                      </p>
                    </div>
                  ) : (
                    messages.map((m, idx) => (
                      <div
                        key={idx}
                        className={`flex ${
                          m.sender === 'user' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <div
                          className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                            m.sender === 'user'
                              ? 'bg-emerald-600 text-white rounded-br-xs'
                              : 'bg-slate-100 border border-slate-200 text-slate-800 rounded-bl-xs'
                          }`}
                        >
                          <span
                            className={`block text-[10px] font-semibold mb-0.5 ${
                              m.sender === 'user'
                                ? 'text-emerald-100'
                                : 'text-emerald-700'
                            }`}
                          >
                            {m.sender === 'user' ? 'You' : 'Ollie'} · {m.time}
                          </span>
                          <p>{m.text}</p>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}

              {activePanel === 'notes' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
                  {course.summary?.overview && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1">
                      <p className="text-xs font-semibold text-emerald-800">
                        Chapter Overview
                      </p>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {course.summary.overview}
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      Key Concepts
                    </p>
                    {keyConceptChips.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Ask Ollie about any topic from {course.title}.
                      </p>
                    ) : (
                      keyConceptChips.map((concept, i) => (
                        <div
                          key={i}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5"
                        >
                          <p className="text-xs font-semibold text-slate-900">
                            {concept.title}
                          </p>
                          {concept.detail && (
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {concept.detail}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Phone Call Keypad & End Call Button */}
        <div className="shrink-0 pt-2 space-y-6">
          {/* 3x2 Phone Call Option Grid */}
          <div className="grid grid-cols-3 gap-x-4 gap-y-4 max-w-xs sm:max-w-sm mx-auto">
            {/* 1. Mute */}
            <button
              type="button"
              onClick={() => setIsMicMuted((v) => !v)}
              disabled={!isConnected}
              className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-45"
            >
              <span
                className={`w-16 h-16 rounded-full flex items-center justify-center border transition-all shadow-xs ${
                  isMicMuted
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                {isMicMuted ? (
                  <MicOff className="w-6 h-6" />
                ) : (
                  <Mic className="w-6 h-6" />
                )}
              </span>
              <span className="text-xs font-medium text-slate-700">
                {isMicMuted ? 'Muted' : 'Mute'}
              </span>
            </button>

            {/* 2. Calculator */}
            <button
              type="button"
              onClick={() => handleTogglePanel('calculator')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <span
                className={`w-16 h-16 rounded-full flex items-center justify-center border transition-all shadow-xs ${
                  activePanel === 'calculator'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <Calculator className="w-6 h-6" />
              </span>
              <span className="text-xs font-medium text-slate-700">Calculator</span>
            </button>

            {/* 3. Loud Speaker */}
            <button
              type="button"
              onClick={() => setIsLoudSpeaker((v) => !v)}
              aria-pressed={isLoudSpeaker}
              title={
                isLoudSpeaker
                  ? 'Loud speaker on (using main speaker) — tap for normal voice call'
                  : 'Normal voice call — tap to switch to loud speaker'
              }
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <span
                className={`w-16 h-16 rounded-full flex items-center justify-center border transition-all shadow-xs ${
                  isLoudSpeaker
                    ? 'bg-sky-600 border-sky-600 text-white shadow-sky-600/20'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                {isLoudSpeaker ? (
                  <Volume2 className="w-6 h-6" />
                ) : (
                  <Volume1 className="w-6 h-6" />
                )}
              </span>
              <span className="text-xs font-medium text-slate-700">Speaker</span>
            </button>

            {/* 4. Transcript / Captions */}
            <button
              type="button"
              onClick={() => handleTogglePanel('transcript')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <span
                className={`w-16 h-16 rounded-full flex items-center justify-center border transition-all shadow-xs ${
                  activePanel === 'transcript'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <MessageSquareText className="w-6 h-6" />
              </span>
              <span className="text-xs font-medium text-slate-700">Captions</span>
            </button>

            {/* 5. Notes */}
            <button
              type="button"
              onClick={() => handleTogglePanel('notes')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <span
                className={`w-16 h-16 rounded-full flex items-center justify-center border transition-all shadow-xs ${
                  activePanel === 'notes'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <BookOpen className="w-6 h-6" />
              </span>
              <span className="text-xs font-medium text-slate-700">Notes</span>
            </button>

            {/* 6. Hold */}
            <button
              type="button"
              onClick={() => setIsOnHold((v) => !v)}
              disabled={!isConnected}
              className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-45"
            >
              <span
                className={`w-16 h-16 rounded-full flex items-center justify-center border transition-all shadow-xs ${
                  isOnHold
                    ? 'bg-amber-500 border-amber-500 text-white'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                {isOnHold ? (
                  <Play className="w-6 h-6" />
                ) : (
                  <Pause className="w-6 h-6" />
                )}
              </span>
              <span className="text-xs font-medium text-slate-700">
                {isOnHold ? 'Resume' : 'Hold'}
              </span>
            </button>
          </div>

          {/* Centered Red Phone End Call Button */}
          <div className="flex justify-center">
            <button
              type="button"
              data-tv-back="true"
              data-tv-autofocus="true"
              onClick={handleEndCall}
              className="w-[72px] h-[72px] rounded-full bg-rose-600 hover:bg-rose-700 active:scale-95 text-white flex items-center justify-center shadow-lg shadow-rose-600/30 transition-all cursor-pointer"
              aria-label="End Call"
              title="End Call"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OllieCallModal: React.FC<OllieCallModalProps> = ({
  isOpen,
  onClose,
  course,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[75] overflow-y-auto bg-[#F8FAFC]">
      <OllieCallScreen course={course} onClose={onClose} />
    </div>
  );
};