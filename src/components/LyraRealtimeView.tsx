import React, { useEffect, useRef, useState } from 'react';
import { resolveApiUrl } from '../lib/apiBase';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CloudRain,
  Disc3,
  ExternalLink,
  FolderUp,
  Globe,
  Headphones,
  Heart,
  Info,
  Link2,
  ListMusic,
  Loader2,
  Music,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  LYRA_TRACKS,
  lyraEngine,
  LyraTrack,
} from '../lib/lyraRealtimeAudio';
import {
  clearAllFavorites,
  FavoriteTrack,
  isSongFavorited,
  removeFavoriteTrack,
  subscribeFavorites,
  toggleFavoriteTrack,
} from '../lib/playlistStorage';
import { MascotOllie } from './MascotOllie';

interface LyraRealtimeViewProps {
  onBackToStudy: () => void;
  userTotalXp?: number;
  userId?: string;
}

export interface ExternalTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  duration: number;
  artworkUrl: string | null;
  streamUrl: string;
  source: 'Audius' | 'Apple Music Preview' | 'Custom Link' | 'Local Audio' | 'Lyra Synth';
  isFullTrack: boolean;
  externalUrl?: string;
}

interface EmbeddedMedia {
  provider: 'YouTube' | 'Spotify';
  embedUrl: string;
  originalUrl: string;
}

const PRESET_PROMPTS = [
  'Chill lofi hip-hop study beat with warm electric piano',
  'Peaceful acoustic fingerstyle guitar with gentle mountain wind',
  'Soothing meditative ambient synth pads for deep focus',
  'Gentle classical piano melody with distant rain backdrop',
];

const EXTERNAL_GENRES = ['Lo-Fi', 'Ambient', 'Acoustic', 'Electronic', 'Classical', 'All'];

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function parseExternalEmbed(rawUrl: string): EmbeddedMedia | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

    const host = parsed.hostname.toLowerCase();

    // YouTube
    if (host.includes('youtube.com') || host === 'youtu.be' || host === 'm.youtube.com') {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = parsed.pathname.slice(1).split('/')[0] || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      } else {
        videoId = parsed.searchParams.get('v') || '';
      }
      if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return {
          provider: 'YouTube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`,
          originalUrl: rawUrl,
        };
      }
    }

    // Spotify
    if (host === 'open.spotify.com') {
      const match = parsed.pathname.match(/^\/(track|album|playlist|episode)\/([a-zA-Z0-9]{15,30})/);
      if (match) {
        const [, kind, id] = match;
        return {
          provider: 'Spotify',
          embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator`,
          originalUrl: rawUrl,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const LyraRealtimeView: React.FC<LyraRealtimeViewProps> = ({
  onBackToStudy,
  userTotalXp = 0,
  userId,
}) => {
  // Active playback mode: 'external' (songs by other artists) or 'synth' (built-in Lyra generative engine)
  const [playbackMode, setPlaybackMode] = useState<'external' | 'synth'>('external');

  // Favorites & Playlist State
  const [favorites, setFavorites] = useState<FavoriteTrack[]>([]);
  const [activeTab, setActiveTab] = useState<'discover' | 'playlist'>('discover');
  const [shuffleMode, setShuffleMode] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Synth Engine State
  const [isSynthPlaying, setIsSynthPlaying] = useState<boolean>(() => lyraEngine.isAudioPlaying());
  const [currentSynthTrack, setCurrentSynthTrack] = useState<LyraTrack>(() =>
    lyraEngine.getSelectedTrack()
  );
  const [beatsEnabled, setBeatsEnabled] = useState<boolean>(true);

  // External Songs State
  const [selectedGenre, setSelectedGenre] = useState<string>('Lo-Fi');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [externalTracks, setExternalTracks] = useState<ExternalTrack[]>([]);
  const [loadingExternal, setLoadingExternal] = useState<boolean>(false);
  const [externalError, setExternalError] = useState<string | null>(null);
  const [currentExtTrack, setCurrentExtTrack] = useState<ExternalTrack | null>(null);
  const [isExtPlaying, setIsExtPlaying] = useState<boolean>(false);
  const [extCurrentTime, setExtCurrentTime] = useState<number>(0);
  const [extDuration, setExtDuration] = useState<number>(0);
  const [extAudioError, setExtAudioError] = useState<string | null>(null);

  // Custom URL / YouTube / Spotify / Local file import
  const [showImportPanel, setShowImportPanel] = useState<boolean>(false);
  const [customLinkInput, setCustomLinkInput] = useState<string>('');
  const [customLinkError, setCustomLinkError] = useState<string | null>(null);
  const [embeddedMedia, setEmbeddedMedia] = useState<EmbeddedMedia | null>(null);

  // Shared Volume & Ambient Layers
  const [masterVolume, setMasterVolume] = useState<number>(0.75);
  const [rainVol, setRainVol] = useState<number>(0);
  const [vinylVol, setVinylVol] = useState<number>(0);
  const [windVol, setWindVol] = useState<number>(0);

  // Break Countdown Timer
  const [timerDurationMinutes, setTimerDurationMinutes] = useState<number>(5);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(5 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerFinished, setTimerFinished] = useState<boolean>(false);

  // Lyria AI Cloud generation
  const [lyriaPrompt, setLyriaPrompt] = useState('');
  const [isGeneratingLyria, setIsGeneratingLyria] = useState(false);
  const [lyriaAudioUrl, setLyriaAudioUrl] = useState<string | null>(null);
  const [lyriaLyrics, setLyriaLyrics] = useState<string | null>(null);
  const [lyriaNotice, setLyriaNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const cloudAudioRef = useRef<HTMLAudioElement | null>(null);
  const extAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);
  const toastTimeoutRef = useRef<number | null>(null);

  const isAnyPlaying = playbackMode === 'synth' ? isSynthPlaying : isExtPlaying;

  // Subscribe to Favorites Playlist changes (localStorage + Firestore)
  useEffect(() => {
    const unsub = subscribeFavorites(userId, (tracks) => {
      setFavorites(tracks);
    });
    return () => unsub();
  }, [userId]);

  // Toast message helper
  function triggerToast(msg: string) {
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    setToastMessage(msg);
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      lyraEngine.stopAll();
      if (extAudioRef.current) {
        extAudioRef.current.pause();
      }
      createdObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      if (toastTimeoutRef.current !== null) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  // Subscribe to realtime synth engine state
  useEffect(() => {
    const unsub = lyraEngine.subscribe((playing, trackId) => {
      setIsSynthPlaying(playing);
      const track = LYRA_TRACKS.find((t) => t.id === trackId);
      if (track) setCurrentSynthTrack(track);
    });
    return () => unsub();
  }, []);

  // Load curated pre-made songs by other artists on mount or genre switch
  useEffect(() => {
    if (!searchQuery.trim()) {
      void fetchDiscoverTracks(selectedGenre);
    }
  }, [selectedGenre]);

  async function fetchDiscoverTracks(genre: string) {
    setLoadingExternal(true);
    setExternalError(null);
    try {
      const res = await fetch(resolveApiUrl(`/api/music/discover?genre=${encodeURIComponent(genre)}`));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load external songs.');
      const tracks: ExternalTrack[] = data.tracks || [];
      setExternalTracks(tracks);
      if (!currentExtTrack && tracks.length > 0) {
        setCurrentExtTrack(tracks[0]);
      }
    } catch (err: any) {
      setExternalError(err?.message || 'Could not load songs right now.');
    } finally {
      setLoadingExternal(false);
    }
  }

  async function handleSearchExternal(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      void fetchDiscoverTracks(selectedGenre);
      return;
    }
    setLoadingExternal(true);
    setExternalError(null);
    try {
      const res = await fetch(resolveApiUrl(`/api/music/search?q=${encodeURIComponent(q)}&source=all`));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed.');
      const tracks: ExternalTrack[] = data.tracks || [];
      setExternalTracks(tracks);
      if (tracks.length === 0) {
        setExternalError(`No playable tracks found for "${q}". Try another artist or song name.`);
      }
    } catch (err: any) {
      setExternalError(err?.message || 'Could not search external music.');
    } finally {
      setLoadingExternal(false);
    }
  }

  // Sync master volume to external <audio>
  useEffect(() => {
    if (extAudioRef.current) {
      extAudioRef.current.volume = masterVolume;
    }
  }, [masterVolume, currentExtTrack]);

  // Live Canvas Audio Visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dataArray = new Uint8Array(64);
    let phase = 0;

    const renderVisualizer = () => {
      lyraEngine.getAnalyserData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barCount = 32;
      const barWidth = canvas.width / barCount - 2;
      let x = 0;
      phase += 0.08;

      for (let i = 0; i < barCount; i++) {
        let val = 8;
        if (playbackMode === 'synth' && isSynthPlaying) {
          val = Math.max(14, dataArray[i] || 20);
        } else if (playbackMode === 'external' && isExtPlaying) {
          const wave =
            Math.sin(phase + i * 0.45) * 0.4 +
            Math.cos(phase * 1.4 - i * 0.25) * 0.35 +
            0.5;
          val = Math.round(45 + wave * 175);
        }

        const barHeight = (val / 255) * (canvas.height - 10) + 4;
        const grad = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - barHeight);
        if (playbackMode === 'external') {
          grad.addColorStop(0, '#8b5cf6'); // violet-500
          grad.addColorStop(1, '#10b981'); // emerald-500
        } else {
          grad.addColorStop(0, '#10b981'); // emerald-500
          grad.addColorStop(1, '#0284c7'); // sky-600
        }

        ctx.fillStyle = grad;
        ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
        x += barWidth + 2;
      }

      animFrameRef.current = requestAnimationFrame(renderVisualizer);
    };

    animFrameRef.current = requestAnimationFrame(renderVisualizer);
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [playbackMode, isSynthPlaying, isExtPlaying]);

  // Pomodoro Break countdown timer
  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  function stopExternalAudio() {
    if (extAudioRef.current) {
      extAudioRef.current.pause();
    }
    setIsExtPlaying(false);
  }

  function handlePlayExternalTrack(track: ExternalTrack | FavoriteTrack) {
    if (track.source === 'Lyra Synth') {
      stopExternalAudio();
      setEmbeddedMedia(null);
      setPlaybackMode('synth');
      const found = LYRA_TRACKS.find((t) => t.id === track.id) || LYRA_TRACKS[0];
      void lyraEngine.startTrack(found.id);
      return;
    }

    lyraEngine.stopTrack();
    if (cloudAudioRef.current) cloudAudioRef.current.pause();
    setEmbeddedMedia(null);
    setExtAudioError(null);
    setPlaybackMode('external');

    if (currentExtTrack?.id === track.id && extAudioRef.current) {
      if (isExtPlaying) {
        extAudioRef.current.pause();
        setIsExtPlaying(false);
      } else {
        extAudioRef.current
          .play()
          .then(() => setIsExtPlaying(true))
          .catch(() => setExtAudioError('Tap play again to start audio playback.'));
      }
      return;
    }

    const extObj: ExternalTrack = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      genre: track.genre,
      duration: track.duration,
      artworkUrl: track.artworkUrl || null,
      streamUrl: track.streamUrl,
      source: track.source as any,
      isFullTrack: track.isFullTrack !== false,
      externalUrl: track.externalUrl,
    };

    setCurrentExtTrack(extObj);
    setExtCurrentTime(0);
    setExtDuration(track.duration || 0);

    setTimeout(() => {
      if (extAudioRef.current) {
        extAudioRef.current.volume = masterVolume;
        extAudioRef.current.load();
        extAudioRef.current
          .play()
          .then(() => setIsExtPlaying(true))
          .catch(() => {
            setIsExtPlaying(false);
            setExtAudioError('Stream unavailable for this mirror. Try another track below.');
          });
      }
    }, 40);
  }

  function handleTogglePlay() {
    if (playbackMode === 'external') {
      if (currentExtTrack) {
        handlePlayExternalTrack(currentExtTrack);
      } else if (activeTab === 'playlist' && favorites.length > 0) {
        handlePlayExternalTrack(favorites[0]);
      } else if (externalTracks.length > 0) {
        handlePlayExternalTrack(externalTracks[0]);
      } else {
        setPlaybackMode('synth');
        void lyraEngine.startTrack(currentSynthTrack.id);
      }
      return;
    }

    if (isSynthPlaying) {
      lyraEngine.stopTrack();
    } else {
      stopExternalAudio();
      if (lyriaAudioUrl && cloudAudioRef.current) {
        cloudAudioRef.current.pause();
      }
      void lyraEngine.startTrack(currentSynthTrack.id);
    }
  }

  function handleSelectSynthTrack(track: LyraTrack) {
    stopExternalAudio();
    setEmbeddedMedia(null);
    setPlaybackMode('synth');
    if (lyriaAudioUrl && cloudAudioRef.current) {
      cloudAudioRef.current.pause();
    }
    void lyraEngine.startTrack(track.id);
  }

  function handleNextTrack() {
    // If active tab is playlist, cycle through favorite tracks
    if (activeTab === 'playlist' && favorites.length > 0) {
      if (shuffleMode && favorites.length > 1) {
        let randIdx = Math.floor(Math.random() * favorites.length);
        const currentIdx = favorites.findIndex((t) => t.id === currentExtTrack?.id);
        if (randIdx === currentIdx) {
          randIdx = (randIdx + 1) % favorites.length;
        }
        handlePlayExternalTrack(favorites[randIdx]);
        return;
      }
      const idx = favorites.findIndex((t) => t.id === currentExtTrack?.id);
      const nextIdx = (idx + 1) % favorites.length;
      handlePlayExternalTrack(favorites[nextIdx]);
      return;
    }

    if (playbackMode === 'external' && externalTracks.length > 0) {
      const idx = externalTracks.findIndex((t) => t.id === currentExtTrack?.id);
      const nextIdx = (idx + 1) % externalTracks.length;
      handlePlayExternalTrack(externalTracks[nextIdx]);
      return;
    }

    const idx = LYRA_TRACKS.findIndex((t) => t.id === currentSynthTrack.id);
    const nextIdx = (idx + 1) % LYRA_TRACKS.length;
    handleSelectSynthTrack(LYRA_TRACKS[nextIdx]);
  }

  function handlePrevTrack() {
    if (activeTab === 'playlist' && favorites.length > 0) {
      const idx = favorites.findIndex((t) => t.id === currentExtTrack?.id);
      const prevIdx = (idx - 1 + favorites.length) % favorites.length;
      handlePlayExternalTrack(favorites[prevIdx]);
      return;
    }

    if (playbackMode === 'external' && externalTracks.length > 0) {
      const idx = externalTracks.findIndex((t) => t.id === currentExtTrack?.id);
      const prevIdx = (idx - 1 + externalTracks.length) % externalTracks.length;
      handlePlayExternalTrack(externalTracks[prevIdx]);
      return;
    }

    const idx = LYRA_TRACKS.findIndex((t) => t.id === currentSynthTrack.id);
    const prevIdx = (idx - 1 + LYRA_TRACKS.length) % LYRA_TRACKS.length;
    handleSelectSynthTrack(LYRA_TRACKS[prevIdx]);
  }

  // Favorite toggling handler
  async function handleToggleFavorite(
    track:
      | ExternalTrack
      | FavoriteTrack
      | LyraTrack
      | { id: string; title: string; artist?: string; streamUrl?: string }
  ) {
    let payload: {
      id: string;
      title: string;
      artist?: string;
      genre?: string;
      duration?: number;
      artworkUrl?: string | null;
      streamUrl: string;
      source?: string;
      isFullTrack?: boolean;
      externalUrl?: string;
    };

    if ('tempo' in track) {
      // LyraTrack
      payload = {
        id: `synth-${track.id}`,
        title: track.title,
        artist: 'Lyra Generative Synth',
        genre: track.mood,
        duration: 0,
        artworkUrl: null,
        streamUrl: `synth://${track.id}`,
        source: 'Lyra Synth',
        isFullTrack: true,
      };
    } else {
      payload = {
        id: track.id,
        title: track.title,
        artist: (track as any).artist || 'Independent Artist',
        genre: (track as any).genre || 'Music',
        duration: (track as any).duration || 0,
        artworkUrl: (track as any).artworkUrl || null,
        streamUrl: (track as any).streamUrl || '',
        source: (track as any).source || 'Audius',
        isFullTrack: (track as any).isFullTrack !== false,
        externalUrl: (track as any).externalUrl,
      };
    }

    const added = await toggleFavoriteTrack(payload, userId);
    triggerToast(
      added
        ? `Added "${payload.title}" to your study playlist! ❤️`
        : `Removed "${payload.title}" from playlist.`
    );
  }

  // Quick seed favorites with trending tracks if playlist is empty
  async function handleSeedFavorites() {
    if (externalTracks.length === 0) return;
    const toAdd = externalTracks.slice(0, 3);
    for (const t of toAdd) {
      await toggleFavoriteTrack(t, userId);
    }
    triggerToast(`Added 3 popular study tracks to your playlist! ❤️`);
  }

  function handleMasterVolume(val: number) {
    setMasterVolume(val);
    lyraEngine.setMasterVolume(val);
    if (extAudioRef.current) {
      extAudioRef.current.volume = val;
    }
  }

  function handleAmbientVolume(type: 'rain' | 'vinyl' | 'wind', val: number) {
    if (type === 'rain') setRainVol(val);
    else if (type === 'vinyl') setVinylVol(val);
    else if (type === 'wind') setWindVol(val);
    lyraEngine.setAmbientVolume(type, val);
  }

  function handleToggleBeats() {
    const next = !beatsEnabled;
    setBeatsEnabled(next);
    lyraEngine.toggleBeats(next);
  }

  function handleImportCustomLink(e: React.FormEvent) {
    e.preventDefault();
    setCustomLinkError(null);
    const raw = customLinkInput.trim();
    if (!raw) return;

    // 1. YouTube or Spotify link
    const embed = parseExternalEmbed(raw);
    if (embed) {
      lyraEngine.stopTrack();
      stopExternalAudio();
      setEmbeddedMedia(embed);
      setShowImportPanel(false);
      setCustomLinkInput('');
      return;
    }

    // 2. Direct audio URL
    try {
      const url = new URL(raw);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new Error('Invalid protocol');
      }
      const fileName = decodeURIComponent(url.pathname.split('/').pop() || 'External Audio Track');
      const customTrack: ExternalTrack = {
        id: `custom-${Date.now()}`,
        title: fileName.replace(/\.(mp3|wav|m4a|ogg|aac)$/i, '') || 'External Audio Track',
        artist: url.hostname.replace(/^www\./, ''),
        genre: 'External URL',
        duration: 0,
        artworkUrl: null,
        streamUrl: raw,
        source: 'Custom Link',
        isFullTrack: true,
        externalUrl: raw,
      };
      setExternalTracks((prev) => [customTrack, ...prev]);
      handlePlayExternalTrack(customTrack);
      setShowImportPanel(false);
      setCustomLinkInput('');
      triggerToast('Custom audio link loaded! Click ❤️ to save to playlist.');
    } catch {
      setCustomLinkError(
        'Please paste a valid YouTube link, Spotify track/playlist link, or direct MP3/audio URL.'
      );
    }
  }

  function handleLocalAudioFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    createdObjectUrlsRef.current.push(objectUrl);

    const localTrack: ExternalTrack = {
      id: `local-${Date.now()}`,
      title: file.name.replace(/\.[^/.]+$/, ''),
      artist: 'Your Device',
      genre: 'Local File',
      duration: 0,
      artworkUrl: null,
      streamUrl: objectUrl,
      source: 'Local Audio',
      isFullTrack: true,
    };

    setExternalTracks((prev) => [localTrack, ...prev]);
    handlePlayExternalTrack(localTrack);
    setShowImportPanel(false);
    triggerToast('Local audio loaded! Click ❤️ to add to your study playlist.');
    e.target.value = '';
  }

  function handleSetTimer(mins: number) {
    setTimerDurationMinutes(mins);
    setTimerSecondsLeft(mins * 60);
    setTimerRunning(false);
    setTimerFinished(false);
  }

  function handleResetTimer() {
    setTimerSecondsLeft(timerDurationMinutes * 60);
    setTimerRunning(false);
    setTimerFinished(false);
  }

  async function handleGenerateLyriaTrack(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const promptToUse = lyriaPrompt.trim() || PRESET_PROMPTS[0];
    setIsGeneratingLyria(true);
    setLyriaNotice(null);

    try {
      const res = await fetch(resolveApiUrl('/api/lyria-music'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: promptToUse }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.paidRequired) {
          setLyriaNotice(
            'Google Lyria cloud generation requires a paid AI Studio key. Switch to Songs by Other Artists above or use our free built-in synth!'
          );
          return;
        }
        throw new Error(data.error || 'Could not generate music clip.');
      }

      if (data.audioDataUrl) {
        lyraEngine.stopTrack();
        stopExternalAudio();
        setLyriaAudioUrl(data.audioDataUrl);
        setLyriaLyrics(data.lyrics || null);
        setLyriaNotice('Playing generated Lyria track!');
      }
    } catch (err: any) {
      setLyriaNotice(err?.message || 'Music generation failed.');
    } finally {
      setIsGeneratingLyria(false);
    }
  }

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Determine current active track object for player heart icon
  const currentActiveTrackForHeart =
    playbackMode === 'external'
      ? currentExtTrack
      : {
          id: `synth-${currentSynthTrack.id}`,
          title: currentSynthTrack.title,
          artist: 'Lyra Generative Synth',
          genre: currentSynthTrack.mood,
          duration: 0,
          artworkUrl: null,
          streamUrl: `synth://${currentSynthTrack.id}`,
          source: 'Lyra Synth',
          isFullTrack: true,
        };

  const isCurrentPlayingFavorited = currentActiveTrackForHeart
    ? isSongFavorited(currentActiveTrackForHeart.id, userId)
    : false;

  return (
    <div className="space-y-6">
      {/* Toast Feedback Banner */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-xl shadow-xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Hidden <audio> element driving external artist tracks, Apple Music previews, custom URLs, and local MP3s */}
      <audio
        ref={extAudioRef}
        src={currentExtTrack?.streamUrl || undefined}
        onTimeUpdate={() => {
          if (extAudioRef.current) {
            setExtCurrentTime(extAudioRef.current.currentTime || 0);
          }
        }}
        onLoadedMetadata={() => {
          if (extAudioRef.current && Number.isFinite(extAudioRef.current.duration)) {
            setExtDuration(extAudioRef.current.duration);
          }
        }}
        onEnded={() => {
          setIsExtPlaying(false);
          handleNextTrack();
        }}
        onError={() => {
          setIsExtPlaying(false);
          if (currentExtTrack) {
            setExtAudioError('Could not load this stream. Try another track or paste a YouTube/Spotify link.');
          }
        }}
      />

      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => {
              lyraEngine.stopAll();
              stopExternalAudio();
              onBackToStudy();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Library</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-mono font-semibold">
                <Headphones className="w-3 h-3" />
                ACTIVE STUDY BREAK
              </span>
              <span className="text-xs text-slate-500 font-mono">
                {userTotalXp > 0 ? `${userTotalXp} Total XP Earned` : 'Milestone Break'}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
              Lyra Realtime &amp; Playlist
            </h1>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              lyraEngine.stopTrack();
              setPlaybackMode('external');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              playbackMode === 'external'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-violet-600" />
            <span>Songs by Other Artists</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopExternalAudio();
              setPlaybackMode('synth');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              playbackMode === 'synth'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Radio className="w-3.5 h-3.5 text-emerald-600" />
            <span>Lyra Live Synth</span>
          </button>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Music Player + Pre-made Songs & Playlist Browser */}
        <div className="lg:col-span-8 space-y-6">
          {/* Embedded YouTube / Spotify Player (when pasted by user) */}
          {embeddedMedia && (
            <div className="bg-slate-950 text-white rounded-3xl p-5 border border-slate-800 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-300 font-semibold">
                  <Link2 className="w-4 h-4" />
                  <span>PLAYING FROM {embeddedMedia.provider.toUpperCase()}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEmbeddedMedia(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-300 hover:text-white bg-slate-900 rounded-lg cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Close Embed</span>
                </button>
              </div>
              <iframe
                src={embeddedMedia.embedUrl}
                title={`${embeddedMedia.provider} player`}
                className={`w-full rounded-2xl border border-slate-800 ${
                  embeddedMedia.provider === 'YouTube' ? 'aspect-video' : 'h-40'
                }`}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}

          {/* Main Visualizer & Player Card */}
          <div className="bg-slate-950 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-72 h-72 bg-violet-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  {playbackMode === 'external' && (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {currentExtTrack?.artworkUrl ? (
                        <img
                          src={currentExtTrack.artworkUrl}
                          alt={currentExtTrack.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Music className="w-8 h-8 text-violet-400" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    {playbackMode === 'external' ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 text-xs font-mono font-medium border border-violet-500/30">
                            {currentExtTrack?.source || 'External Catalog'}
                          </span>
                          {currentExtTrack?.genre && (
                            <span className="text-xs text-slate-400 font-mono">
                              {currentExtTrack.genre}
                            </span>
                          )}
                          {currentExtTrack && !currentExtTrack.isFullTrack && (
                            <span className="text-[11px] font-mono text-amber-300">
                              30s Preview
                            </span>
                          )}
                        </div>
                        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                          {currentExtTrack?.title || 'Pick a song below to start'}
                        </h2>
                        <p className="text-sm text-slate-400 mt-0.5 truncate">
                          {currentExtTrack
                            ? `By ${currentExtTrack.artist}`
                            : 'Stream full songs from independent artists or save to your playlist'}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-mono font-medium border border-emerald-500/30">
                            {currentSynthTrack.mood}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">
                            {currentSynthTrack.tempo} BPM · Built-in Synth
                          </span>
                        </div>
                        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                          {currentSynthTrack.title}
                        </h2>
                        <p className="text-sm text-slate-400 mt-1">
                          {currentSynthTrack.subtitle}
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* Live Spectrum Waveform Canvas */}
                <div className="bg-slate-900/80 p-2.5 rounded-2xl border border-slate-800/80 flex flex-col items-center shrink-0">
                  <canvas
                    ref={canvasRef}
                    width={200}
                    height={55}
                    className="w-40 sm:w-44 h-12 rounded-lg"
                  />
                  <span className="text-[10px] font-mono text-emerald-400 mt-1 uppercase tracking-wider">
                    {isAnyPlaying
                      ? playbackMode === 'external'
                        ? 'Streaming Audio'
                        : 'Synthesizer Active'
                      : 'Player Ready'}
                  </span>
                </div>
              </div>

              {/* Scrubber for External Tracks */}
              {playbackMode === 'external' && currentExtTrack && (
                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, extDuration || currentExtTrack.duration || 100)}
                    value={extCurrentTime}
                    onChange={(e) => {
                      const next = parseFloat(e.target.value);
                      setExtCurrentTime(next);
                      if (extAudioRef.current) {
                        extAudioRef.current.currentTime = next;
                      }
                    }}
                    className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-400"
                    aria-label="Track progress"
                  />
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>{formatDuration(extCurrentTime)}</span>
                    <span>{formatDuration(extDuration || currentExtTrack.duration)}</span>
                  </div>
                  {extAudioError && (
                    <p className="text-xs text-amber-300">{extAudioError}</p>
                  )}
                </div>
              )}

              {/* Interactive Player Controls */}
              <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handlePrevTrack}
                    className="p-2.5 text-slate-400 hover:text-white hover:bg-slate-900 rounded-xl transition-colors cursor-pointer"
                    aria-label="Previous track"
                  >
                    <SkipBack className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className={`w-13 h-13 rounded-2xl text-slate-950 flex items-center justify-center transition-transform active:scale-95 shadow-lg cursor-pointer ${
                      playbackMode === 'external'
                        ? 'bg-violet-400 hover:bg-violet-300 shadow-violet-500/25'
                        : 'bg-emerald-500 hover:bg-emerald-400 shadow-emerald-500/25'
                    }`}
                    aria-label={isAnyPlaying ? 'Pause music' : 'Play music'}
                  >
                    {isAnyPlaying ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleNextTrack}
                    className="p-2.5 text-slate-400 hover:text-white hover:bg-slate-900 rounded-xl transition-colors cursor-pointer"
                    aria-label="Next track"
                  >
                    <SkipForward className="w-5 h-5" />
                  </button>

                  {/* Favorite Heart Button for Current Song */}
                  {currentActiveTrackForHeart && (
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(currentActiveTrackForHeart)}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                        isCurrentPlayingFavorited
                          ? 'border-rose-500/40 bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                      title={
                        isCurrentPlayingFavorited
                          ? 'In your Playlist (Click to remove)'
                          : 'Add to Favorites Playlist'
                      }
                      aria-label="Toggle favorite"
                    >
                      <Heart
                        className={`w-5 h-5 ${
                          isCurrentPlayingFavorited ? 'fill-rose-500 text-rose-500' : ''
                        }`}
                      />
                      <span className="text-xs font-semibold hidden sm:inline">
                        {isCurrentPlayingFavorited ? 'Favorited' : 'Favorite'}
                      </span>
                    </button>
                  )}

                  {/* Shuffle Button for Playlist */}
                  {activeTab === 'playlist' && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = !shuffleMode;
                        setShuffleMode(next);
                        triggerToast(next ? 'Shuffle enabled' : 'Shuffle disabled');
                      }}
                      className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                        shuffleMode
                          ? 'border-violet-500/40 bg-violet-500/20 text-violet-300'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                      title={shuffleMode ? 'Shuffle: ON' : 'Shuffle: OFF'}
                      aria-label="Toggle shuffle"
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                  )}

                  {playbackMode === 'synth' && (
                    <button
                      type="button"
                      onClick={handleToggleBeats}
                      className={`ml-2 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        beatsEnabled
                          ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-800 bg-slate-900 text-slate-500 hover:text-slate-300'
                      }`}
                      title="Toggle lofi drums & rhythm on/off"
                    >
                      {beatsEnabled ? 'Drums: On' : 'Drums: Muted'}
                    </button>
                  )}

                  {playbackMode === 'external' && currentExtTrack?.externalUrl && (
                    <a
                      href={currentExtTrack.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-xl transition-colors"
                    >
                      <span>Open Source</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {/* Master Volume Slider */}
                <div className="flex items-center gap-2.5 text-slate-400">
                  <button
                    type="button"
                    onClick={() => handleMasterVolume(masterVolume > 0 ? 0 : 0.7)}
                    className="hover:text-white transition-colors cursor-pointer"
                    aria-label={masterVolume === 0 ? 'Unmute' : 'Mute'}
                  >
                    {masterVolume === 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={masterVolume}
                    onChange={(e) => handleMasterVolume(parseFloat(e.target.value))}
                    className="w-24 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    aria-label="Master volume"
                  />
                  <span className="text-xs font-mono text-slate-500 w-8 tabular-nums">
                    {Math.round(masterVolume * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Pre-made Songs by Other Artists & Favorites Playlist Browser */}
          {playbackMode === 'external' ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              {/* Top Row: Navigation between Discover Songs and Favorites Playlist */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('discover')}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer ${
                      activeTab === 'discover'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Globe className="w-4 h-4" />
                    <span>Discover Songs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('playlist')}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer relative ${
                      activeTab === 'playlist'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    <Heart className="w-4 h-4 fill-current" />
                    <span>My Playlist</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[11px] font-mono font-bold ${
                        activeTab === 'playlist' ? 'bg-white/20 text-white' : 'bg-rose-200 text-rose-900'
                      }`}
                    >
                      {favorites.length}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImportPanel((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-800 bg-violet-50 border border-violet-200 rounded-xl hover:bg-violet-100 transition-colors cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Paste Link / Audio File</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleLocalAudioFile}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Paste YouTube / Spotify / MP3 Link or Local Audio Drawer */}
              {showImportPanel && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Play &amp; Favorite from YouTube, Spotify, MP3 URL, or Local Files
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowImportPanel(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <form onSubmit={handleImportCustomLink} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={customLinkInput}
                      onChange={(e) => setCustomLinkInput(e.target.value)}
                      placeholder="Paste YouTube link, Spotify track/playlist URL, or .mp3 link..."
                      className="flex-1 min-w-[220px] px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 rounded-xl hover:bg-violet-700 cursor-pointer"
                    >
                      Load Link
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer"
                    >
                      <FolderUp className="w-3.5 h-3.5" />
                      <span>Choose Audio File</span>
                    </button>
                  </form>
                  {customLinkError && (
                    <p className="text-xs text-rose-600">{customLinkError}</p>
                  )}
                </div>
              )}

              {/* TAB 1: FAVORITES PLAYLIST VIEW */}
              {activeTab === 'playlist' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-rose-50/70 border border-rose-100 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center">
                        <ListMusic className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-display text-sm font-bold text-slate-900">
                          Your Favorited Study Playlist
                        </h4>
                        <p className="text-xs text-slate-600">
                          {favorites.length} {favorites.length === 1 ? 'song' : 'songs'} saved · Cloud synced
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {favorites.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handlePlayExternalTrack(favorites[0])}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-rose-600 rounded-lg hover:bg-rose-700 cursor-pointer shadow-xs"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Play Playlist</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const randIdx = Math.floor(Math.random() * favorites.length);
                              handlePlayExternalTrack(favorites[randIdx]);
                              setShuffleMode(true);
                              triggerToast('Shuffled playlist!');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <Shuffle className="w-3.5 h-3.5" />
                            <span>Shuffle</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Clear all songs from your favorites playlist?')) {
                                void clearAllFavorites(userId);
                                triggerToast('Playlist cleared.');
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                            title="Clear entire playlist"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {favorites.length === 0 ? (
                    <div className="py-12 px-6 rounded-2xl border border-dashed border-slate-300 text-center space-y-3 bg-slate-50/50">
                      <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-500 mx-auto flex items-center justify-center">
                        <Heart className="w-6 h-6" />
                      </div>
                      <h4 className="font-display text-base font-bold text-slate-900">
                        Your Playlist is Empty
                      </h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                        Favorite any song by clicking the <Heart className="w-3.5 h-3.5 inline text-rose-500 fill-rose-500 mx-0.5" /> heart icon while listening to build your personalized study playlist.
                      </p>
                      <div className="pt-2 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab('discover')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Browse Trending Songs</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSeedFavorites}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-rose-600" />
                          <span>Add 3 Popular Study Beats</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
                      {favorites.map((track) => {
                        const isSelected = currentExtTrack?.id === track.id;
                        return (
                          <div
                            key={track.id}
                            className={`p-3 rounded-xl border text-left transition-all flex items-center gap-3 ${
                              isSelected
                                ? 'border-rose-500 bg-rose-50/60 ring-2 ring-rose-200'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handlePlayExternalTrack(track)}
                              className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
                            >
                              {track.artworkUrl ? (
                                <img
                                  src={track.artworkUrl}
                                  alt={track.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Music className="w-5 h-5 text-slate-400" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handlePlayExternalTrack(track)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <h4 className="font-display text-sm font-bold text-slate-900 truncate">
                                {track.title}
                              </h4>
                              <p className="text-xs text-slate-600 truncate">{track.artist}</p>
                              <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono text-slate-500">
                                <span className="px-1.5 py-0.5 rounded font-semibold bg-rose-100 text-rose-800">
                                  {track.source === 'Audius' ? 'Full Song' : track.source}
                                </span>
                                {track.duration > 0 && <span>{formatDuration(track.duration)}</span>}
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handlePlayExternalTrack(track)}
                                className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                                aria-label="Play track"
                              >
                                {isSelected && isExtPlaying ? (
                                  <Pause className="w-4 h-4 fill-current text-rose-600" />
                                ) : (
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeFavoriteTrack(track.id, userId)}
                                className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                                title="Remove from playlist"
                                aria-label="Remove from playlist"
                              >
                                <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* TAB 2: DISCOVER SONGS VIEW */
                <div className="space-y-4">
                  {/* Search Bar across Audius & Global Song Catalog */}
                  <form onSubmit={handleSearchExternal} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search any song, artist, lofi beat, piano, pop, or study mix..."
                        className="w-full pl-10 pr-9 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            void fetchDiscoverTracks(selectedGenre);
                          }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label="Clear search"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={loadingExternal}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                    >
                      {loadingExternal ? 'Searching...' : 'Search'}
                    </button>
                  </form>

                  {/* Genre Discovery Filters */}
                  <div className="flex flex-wrap items-center gap-2">
                    {EXTERNAL_GENRES.map((genre) => (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedGenre(genre);
                        }}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          !searchQuery && selectedGenre === genre
                            ? 'border-violet-600 bg-violet-50 text-violet-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {genre}
                      </button>
                    ))}
                  </div>

                  {/* Track List */}
                  {loadingExternal ? (
                    <div className="py-10 flex flex-col items-center justify-center text-slate-500 gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
                      <span className="text-xs">Loading songs from external artists...</span>
                    </div>
                  ) : externalError && externalTracks.length === 0 ? (
                    <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600 space-y-2">
                      <p>{externalError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          void fetchDiscoverTracks('Lo-Fi');
                        }}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                      >
                        Reload Trending Songs
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
                      {externalTracks.map((track) => {
                        const isSelected = currentExtTrack?.id === track.id;
                        const isFav = isSongFavorited(track.id, userId);
                        return (
                          <div
                            key={track.id}
                            className={`p-3 rounded-xl border text-left transition-all flex items-center gap-3 ${
                              isSelected
                                ? 'border-violet-500 bg-violet-50/70 ring-2 ring-violet-200'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handlePlayExternalTrack(track)}
                              className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
                            >
                              {track.artworkUrl ? (
                                <img
                                  src={track.artworkUrl}
                                  alt={track.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Music className="w-5 h-5 text-slate-400" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handlePlayExternalTrack(track)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <h4 className="font-display text-sm font-bold text-slate-900 truncate">
                                {track.title}
                              </h4>
                              <p className="text-xs text-slate-600 truncate">{track.artist}</p>
                              <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono text-slate-500">
                                <span
                                  className={`px-1.5 py-0.5 rounded font-semibold ${
                                    track.source === 'Audius'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : track.source === 'Apple Music Preview'
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-violet-100 text-violet-800'
                                  }`}
                                >
                                  {track.source === 'Audius' ? 'Full Song' : track.source}
                                </span>
                                {track.duration > 0 && (
                                  <span>{formatDuration(track.duration)}</span>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handlePlayExternalTrack(track)}
                                className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                                aria-label="Play song"
                              >
                                {isSelected && isExtPlaying ? (
                                  <Pause className="w-4 h-4 fill-current text-violet-600" />
                                ) : (
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleFavorite(track)}
                                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                  isFav
                                    ? 'text-rose-500 hover:bg-rose-50'
                                    : 'text-slate-400 hover:text-rose-500 hover:bg-slate-100'
                                }`}
                                title={isFav ? 'Remove from Playlist' : 'Add to Playlist'}
                                aria-label="Favorite song"
                              >
                                <Heart
                                  className={`w-4 h-4 ${isFav ? 'fill-rose-500' : ''}`}
                                />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Music Station Channels Selector (Built-in Synth) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Select Built-in Generative Study Station
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Zero-latency algorithmic synthesizer channels. Click the heart on any station to add to your study playlist!
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {LYRA_TRACKS.map((track) => {
                    const isSelected = track.id === currentSynthTrack.id;
                    const isFav = isSongFavorited(`synth-${track.id}`, userId);
                    return (
                      <div
                        key={track.id}
                        className={`p-4 rounded-xl border text-left transition-all flex items-start justify-between gap-3 ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-200 shadow-xs'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSynthTrack(track)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className={`text-xs font-mono font-semibold ${
                                isSelected ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {track.tempo} BPM
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-xs text-slate-500">{track.mood}</span>
                          </div>
                          <h4 className="font-display text-sm font-bold text-slate-900">
                            {track.title}
                          </h4>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                            {track.subtitle}
                          </p>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0 mt-1">
                          <button
                            type="button"
                            onClick={() => handleSelectSynthTrack(track)}
                            className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                            aria-label="Play station"
                          >
                            {isSelected && isSynthPlaying ? (
                              <Pause className="w-4 h-4 fill-current text-emerald-600" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(track)}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                              isFav
                                ? 'text-rose-500 hover:bg-rose-50'
                                : 'text-slate-400 hover:text-rose-500 hover:bg-slate-100'
                            }`}
                            title={isFav ? 'Remove from Playlist' : 'Add to Playlist'}
                            aria-label="Favorite station"
                          >
                            <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500' : ''}`} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Lyria Prompt Generator Studio */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span>Generate Custom Track with Lyria</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Prompt Lyria to synthesize tailored study music for your session.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleGenerateLyriaTrack} className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={lyriaPrompt}
                      onChange={(e) => setLyriaPrompt(e.target.value)}
                      placeholder="e.g. Dreamy acoustic guitar with rain and vinyl warmth..."
                      className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <button
                      type="submit"
                      disabled={isGeneratingLyria}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                    >
                      {isGeneratingLyria ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Synthesizing...</span>
                        </>
                      ) : (
                        <>
                          <Music className="w-4 h-4" />
                          <span>Generate</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {PRESET_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setLyriaPrompt(p)}
                        className="px-2.5 py-1 text-xs rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer text-left truncate max-w-xs"
                      >
                        {p}
                      </button>
                    ))}
                  </div>

                  {lyriaNotice && (
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs text-sky-900 flex items-start gap-2">
                      <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                      <span>{lyriaNotice}</span>
                    </div>
                  )}
                </form>
              </div>
            </>
          )}

          {/* Cloud Generated Track Player (if Lyria was called) */}
          {lyriaAudioUrl && (
            <div className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-800 font-semibold">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>LYRIA GENERATED TRACK READY</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLyriaAudioUrl(null)}
                  className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Close Track
                </button>
              </div>
              <audio
                ref={cloudAudioRef}
                src={lyriaAudioUrl}
                controls
                autoPlay
                className="w-full"
              />
              {lyriaLyrics && (
                <p className="text-xs text-slate-600 italic bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {lyriaLyrics}
                </p>
              )}
            </div>
          )}

          {/* Real-time Ambient Soundscapes Mixer */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Ambient Atmosphere Layering
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Blend soothing rain, vinyl warmth, or mountain wind underneath any playlist song or station.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <div className="flex items-center gap-1.5">
                    <CloudRain className="w-4 h-4 text-sky-600" />
                    <span>Gentle Rain</span>
                  </div>
                  <span className="font-mono text-slate-400">{Math.round(rainVol * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={rainVol}
                  onChange={(e) => handleAmbientVolume('rain', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sky-600"
                  aria-label="Rain volume"
                />
              </div>

              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Disc3 className="w-4 h-4 text-amber-600" />
                    <span>Vinyl Crackle</span>
                  </div>
                  <span className="font-mono text-slate-400">{Math.round(vinylVol * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={vinylVol}
                  onChange={(e) => handleAmbientVolume('vinyl', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-amber-600"
                  aria-label="Vinyl volume"
                />
              </div>

              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Wind className="w-4 h-4 text-teal-600" />
                    <span>Mountain Breeze</span>
                  </div>
                  <span className="font-mono text-slate-400">{Math.round(windVol * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={windVol}
                  onChange={(e) => handleAmbientVolume('wind', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-teal-600"
                  aria-label="Wind volume"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Pomodoro Break Timer & Ollie Study Coach */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Study Break Timer
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-400">Pomodoro Interval</span>
            </div>

            <div className="text-center py-4 bg-slate-50 border border-slate-100 rounded-2xl">
              <span className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
                {formatTimer(timerSecondsLeft)}
              </span>
              <p className="text-xs text-slate-500 mt-1">
                {timerFinished
                  ? 'Break Complete! Feeling recharged?'
                  : timerRunning
                  ? 'Relaxation in progress...'
                  : `${timerDurationMinutes}-minute reset timer ready`}
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[5, 10, 15, 20].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleSetTimer(mins)}
                  className={`py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    timerDurationMinutes === mins
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {mins} min
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className={`flex-1 py-2.5 text-xs font-semibold rounded-xl text-white transition-colors cursor-pointer ${
                  timerRunning
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {timerRunning ? 'Pause Timer' : timerFinished ? 'Restart Timer' : 'Start Break Timer'}
              </button>

              <button
                type="button"
                onClick={handleResetTimer}
                className="p-2.5 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                title="Reset timer"
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {timerFinished && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Break complete! Ready to climb?</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    lyraEngine.stopAll();
                    stopExternalAudio();
                    onBackToStudy();
                  }}
                  className="px-2.5 py-1 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700 cursor-pointer text-[11px]"
                >
                  Resume Climb
                </button>
              </div>
            )}
          </div>

          <MascotOllie
            mood={isAnyPlaying ? 'celebrating' : 'idle'}
            message={
              favorites.length > 0
                ? `You have ${favorites.length} favorite ${
                    favorites.length === 1 ? 'song' : 'songs'
                  } saved in your study playlist! Music pauses give your brain the space to store what you studied.`
                : 'Click the heart icon on any song to save it to your personal study playlist! Regular music pauses help your mind recharge.'
            }
          />

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 text-xs text-slate-600">
            <h4 className="font-display text-sm font-bold text-slate-900">
              Why Breaks Boost Recall
            </h4>
            <p className="leading-relaxed">
              Research in cognitive science shows that deliberate 5–10 minute focus pauses reset mental fatigue, prevent burnout, and allow short-term memory to transfer cleanly into long-term retention.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
