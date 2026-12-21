import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Flame,
  HardDrive,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  cancelLocalMiniLlmDownload,
  checkDeviceSupport,
  deleteLocalMiniLlmCache,
  downloadAndInitLocalMiniLlm,
  generateWithLocalMiniLlm,
  getLocalMiniLlmState,
  LlmComputeDevice,
  LOCAL_MINI_LLM_ID,
  LocalMiniLlmState,
  setLocalMiniLlmEnabled,
  subscribeLocalMiniLlmState,
} from '../lib/localMiniLlm';
import {
  getNeuralEngineState,
  NeuralEngineState,
  subscribeNeuralEngineState,
} from '../lib/localNeuralEmbedder';

interface LocalAiModelModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapterTitle?: string;
}

export const LocalAiModelModal: React.FC<LocalAiModelModalProps> = ({
  isOpen,
  onClose,
  chapterTitle,
}) => {
  const [neuralState, setNeuralState] = useState<NeuralEngineState>(() => getNeuralEngineState());
  const [llmState, setLlmState] = useState<LocalMiniLlmState>(() => getLocalMiniLlmState());
  const [testPrompt, setTestPrompt] = useState('Explain why data exploration is essential in one short sentence.');
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubNeural = subscribeNeuralEngineState(setNeuralState);
    const unsubLlm = subscribeLocalMiniLlmState(setLlmState);
    return () => {
      unsubNeural();
      unsubLlm();
    };
  }, []);

  if (!isOpen) return null;

  const handleStartDownload = async () => {
    setNotice(null);
    const success = await downloadAndInitLocalMiniLlm();
    if (!success) {
      setNotice('Download was interrupted or canceled. You can try again anytime.');
    } else {
      setNotice('Full Local Mini-LLM is ready and cached offline in your browser!');
    }
  };

  const handleDeleteCache = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to remove the Full Local Mini-LLM from browser storage? You can re-download it anytime.'
    );
    if (!confirmed) return;
    const ok = await deleteLocalMiniLlmCache();
    setTestOutput(null);
    setNotice(ok ? 'Removed Full Local Mini-LLM from browser cache (~130 MB freed).' : 'Cache cleared.');
  };

  const handleTestInference = async () => {
    if (!testPrompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setTestOutput(null);
    try {
      const result = await generateWithLocalMiniLlm(testPrompt.trim(), {
        maxNewTokens: 40,
        temperature: 0.05,
        timeoutMs: 6500,
      });
      setTestOutput(result || 'Local LLM returned an empty response. Try another prompt.');
    } catch {
      setTestOutput('Generation error occurred. Check browser WebGPU/WASM compatibility.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] bg-slate-900 border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl overflow-y-auto text-white space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                Offline AI Models &amp; Local LLM
              </h2>
              <p className="text-xs text-slate-400">
                100% in-browser AI engines for Mountain Climb quizzes &amp; question inference
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {notice && (
          <div className="p-2.5 rounded-lg bg-sky-500/15 border border-sky-400/30 text-xs text-sky-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* OPTION 1: Neural Semantic Embeddings (Fast, Default) */}
        <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-semibold text-emerald-400 uppercase tracking-wide">
                Option 1 · Active by Default
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                ~23 MB
              </span>
            </div>
            {neuralState.status === 'ready' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Ready Offline</span>
              </span>
            ) : neuralState.status === 'loading' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Caching ({neuralState.progress}%)</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">Fast Lexical Engine Active</span>
            )}
          </div>

          <h3 className="text-sm font-bold text-white">In-Browser Neural Semantic Model</h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Uses quantized <span className="font-mono text-emerald-300">all-MiniLM-L6-v2</span> combined with pre-compiled chapter rubric checkpoints. Runs at 60fps directly in the browser to accurately understand synonyms and paraphrases.
          </p>

          <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400 font-mono">
            <span>• Zero API calls</span>
            <span>• Runs offline</span>
            <span>• Cached automatically</span>
          </div>
        </div>

        {/* OPTION 2: Full Local Mini-LLM in Browser (User Choice / Downloadable) */}
        <div className="p-4 rounded-xl bg-gradient-to-b from-violet-950/40 to-slate-900 border border-violet-400/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-semibold text-violet-300 uppercase tracking-wide">
                Option 2 · Full Local Mini-LLM
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-violet-500/20 text-violet-200 border border-violet-400/30">
                {llmState.downloadSizeEst}
              </span>
            </div>

            {llmState.status === 'ready' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Downloaded &amp; Ready</span>
              </span>
            ) : llmState.status === 'loading_cache' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading Cached ({llmState.progress}%)</span>
              </span>
            ) : llmState.status === 'downloading' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Downloading {llmState.progress}%</span>
              </span>
            ) : llmState.status === 'disabled' ? (
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-800 text-slate-400">
                Downloaded (Disabled)
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-white/10 text-slate-300">
                Not Downloaded (Optional)
              </span>
            )}
          </div>

          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <span>Full Local Mini-LLM in the Browser</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-violet-400/20 text-violet-200 font-mono">
                SmolLM2-135M-Instruct
              </span>
            </h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Downloads a complete 135M parameter instruction-tuned generative LLM into your browser’s persistent IndexedDB cache. Evaluates subjective reasoning and synthesizes natural-language answers 100% client-side with zero cloud calls.
            </p>
          </div>

          {/* Hardware acceleration badge */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300">
              <Zap className="w-3 h-3 text-amber-300" />
              <span>
                Engine:{' '}
                {llmState.device === 'webgpu'
                  ? 'WebGPU Hardware Accelerated'
                  : 'WebAssembly (WASM)'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300">
              <HardDrive className="w-3 h-3 text-sky-300" />
              <span>Offline Cache: {llmState.isCachedOffline ? 'Saved' : 'Not Saved'}</span>
            </span>
          </div>

          {llmState.status === 'error' && llmState.error && (
            <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <span>{llmState.error}</span>
            </div>
          )}

          {/* Download / Cache Warm-Up Progress Bar */}
          {(llmState.status === 'downloading' || llmState.status === 'loading_cache') && (
            <div className="p-3 rounded-lg bg-black/40 border border-violet-400/20 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-violet-200 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300" />
                  <span>
                    {llmState.status === 'loading_cache'
                      ? 'Loading cached Mini-LLM into memory...'
                      : 'Downloading Mini-LLM weights...'}
                  </span>
                </span>
                <span className="text-amber-300 font-bold">{llmState.progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all duration-300 rounded-full"
                  style={{ width: `${llmState.progress}%` }}
                />
              </div>
              {llmState.activeFile && (
                <div className="flex items-center justify-between text-[11px] text-slate-400 truncate">
                  <span className="truncate">File: {llmState.activeFile}</span>
                  {llmState.status === 'downloading' && (
                    <button
                      type="button"
                      onClick={cancelLocalMiniLlmDownload}
                      className="text-rose-300 hover:text-rose-200 underline cursor-pointer ml-2 shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Action Buttons for Option 2 */}
          <div className="pt-1 flex flex-wrap items-center gap-2">
            {!llmState.isCachedOffline &&
              llmState.status !== 'downloading' &&
              llmState.status !== 'loading_cache' && (
              <button
                type="button"
                onClick={handleStartDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white transition-colors cursor-pointer shadow-md shadow-violet-900/30"
              >
                <Download className="w-4 h-4" />
                <span>Download Local Mini-LLM (~130 MB)</span>
              </button>
            )}

            {llmState.isCachedOffline && (
              <>
                <button
                  type="button"
                  onClick={() => setLocalMiniLlmEnabled(!llmState.enabled)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                    llmState.enabled
                      ? 'bg-emerald-600/30 border-emerald-400/50 text-emerald-200 hover:bg-emerald-600/40'
                      : 'bg-white/10 border-white/15 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{llmState.enabled ? 'Local Mini-LLM: ENABLED' : 'Local Mini-LLM: DISABLED'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDeleteCache}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-300 hover:text-rose-200 hover:bg-rose-500/10 border border-rose-500/20 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete &amp; Free 130MB</span>
                </button>
              </>
            )}
          </div>

          {/* Quick In-Browser Generation Playground when Ready */}
          {llmState.isCachedOffline && llmState.enabled && (
            <div className="mt-2 pt-3 border-t border-violet-400/20 space-y-2">
              <p className="text-[11px] font-semibold text-violet-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>Test Local Mini-LLM in your Browser</span>
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  placeholder="Ask something to generate locally..."
                  className="flex-1 rounded-lg bg-black/40 border border-slate-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400"
                />
                <button
                  type="button"
                  disabled={isGenerating || !testPrompt.trim()}
                  onClick={handleTestInference}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {isGenerating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{isGenerating ? 'Thinking...' : 'Test'}</span>
                </button>
              </div>

              {testOutput && (
                <div className="p-2.5 rounded-lg bg-black/50 border border-violet-400/25 text-xs text-slate-200 leading-relaxed font-sans">
                  <span className="text-[10px] uppercase font-mono text-violet-400 block mb-0.5">
                    Mini-LLM Output (Generated Offline on your Device):
                  </span>
                  {testOutput}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer info & close */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <p>
            Both options operate 100% in your browser. No tokens or text are ever sent to an external server during Mountain Climb.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
