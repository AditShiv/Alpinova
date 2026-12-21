import React, { useEffect, useState } from 'react';
import { CheckCircle2, Dices, Loader2, Lock, Sparkles } from 'lucide-react';
import {
  areAvatarsEqual,
  AVATAR_BACKGROUNDS,
  AVATAR_EYES,
  AVATAR_GLASSES,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIRS,
  AVATAR_HATS,
  AVATAR_OUTFIT_COLORS,
  AVATAR_OUTFITS,
  AVATAR_SKINS,
  createRandomAvatarConfig,
  resolveAvatarConfig,
  SPECIAL_AVATAR_HATS,
  SPECIAL_AVATAR_OUTFITS,
} from '../lib/avatars';
import { useChristmasSeasonActive } from '../lib/christmas2026';
import { formatUserError } from '../lib/errorMessages';
import { AvatarConfig } from '../types/study';
import { UserAvatar } from './UserAvatar';

interface AvatarCustomizerProps {
  uid: string;
  displayName: string;
  currentAvatar?: AvatarConfig;
  avatarFrame?: string;
  unlockedCosmetics?: string[];
  isAdmin?: boolean;
  isNewUi: boolean;
  onSaveAvatar: (avatar: AvatarConfig) => Promise<void>;
}

type CustomizerCategory = 'look' | 'hair' | 'style';

export const AvatarCustomizer: React.FC<AvatarCustomizerProps> = ({
  uid,
  displayName,
  currentAvatar,
  avatarFrame,
  unlockedCosmetics = [],
  isAdmin = false,
  isNewUi,
  onSaveAvatar,
}) => {
  const [draft, setDraft] = useState<AvatarConfig>(() => resolveAvatarConfig(currentAvatar, uid));
  const [activeCategory, setActiveCategory] = useState<CustomizerCategory>('look');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const christmasSeasonActive = useChristmasSeasonActive();

  useEffect(() => {
    setDraft(resolveAvatarConfig(currentAvatar, uid));
  }, [currentAvatar, uid]);

  const savedBaseline = resolveAvatarConfig(currentAvatar, uid);
  const hasUnsavedChanges = !currentAvatar || !areAvatarsEqual(draft, savedBaseline);

  function updateField<K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
    setError(null);
  }

  function handleRandomize() {
    setDraft(createRandomAvatarConfig());
    setSaved(false);
    setError(null);
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await onSaveAvatar(draft);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(formatUserError(err, 'Could not save your avatar right now.'));
    } finally {
      setSaving(false);
    }
  }

  const cardClass = isNewUi
    ? 'rounded-3xl bg-white/95 border-2 border-b-4 border-stone-200/90 shadow-sm p-6 sm:p-7 space-y-5'
    : 'rounded-2xl bg-white border border-slate-200 p-6 space-y-5';

  return (
    <section id="avatar-customizer" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>Custom Avatar Studio</span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Design your Alpinova™ scholar portrait shown on your profile and leaderboard instead of your Google photo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRandomize}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            <Dices className="w-3.5 h-3.5 text-emerald-700" />
            <span>Randomize</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !hasUnsavedChanges}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs disabled:opacity-45 transition-colors cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>{saving ? 'Saving...' : currentAvatar ? 'Save Avatar' : 'Apply Avatar'}</span>
          </button>
        </div>
      </div>

      {saved && (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Avatar saved across your profile and leaderboard.</span>
        </div>
      )}
      {error && (
        <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Live Preview Stage */}
        <div className="md:col-span-4 flex flex-col items-center justify-center p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
          <UserAvatar
            avatar={draft}
            frame={avatarFrame}
            seed={uid}
            name={displayName}
            size={128}
            className="w-32 h-32 rounded-3xl shadow-md border-4 border-white"
          />
          <div className="text-center min-w-0 max-w-full">
            <p className="text-sm font-bold text-slate-900 truncate">{displayName}</p>
            <p className="text-[11px] text-slate-500">
              {hasUnsavedChanges ? 'Unsaved preview' : 'Active avatar'}
            </p>
          </div>
        </div>

        {/* Customization Controls */}
        <div className="md:col-span-8 space-y-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'look', label: 'Backdrop & Face' },
                { id: 'hair', label: 'Hair & Color' },
                { id: 'style', label: 'Glasses, Hats & Outfit' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeCategory === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeCategory === 'look' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Backdrop</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_BACKGROUNDS.map((bg) => {
                    const active = draft.bg === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => updateField('bg', bg.id)}
                        title={bg.label}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold ring-2 ring-emerald-500/20'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                          style={{ background: `linear-gradient(135deg, ${bg.from}, ${bg.to})` }}
                        />
                        <span>{bg.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Skin Tone</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SKINS.map((sk) => {
                    const active = draft.skin === sk.id;
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => updateField('skin', sk.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold ring-2 ring-emerald-500/20'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: sk.base }}
                        />
                        <span>{sk.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Expression</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_EYES.map((eye) => {
                    const active = draft.eyes === eye.id;
                    return (
                      <button
                        key={eye.id}
                        type="button"
                        onClick={() => updateField('eyes', eye.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        {eye.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeCategory === 'hair' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Hairstyle</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_HAIRS.map((hair) => {
                    const active = draft.hair === hair.id;
                    return (
                      <button
                        key={hair.id}
                        type="button"
                        onClick={() => updateField('hair', hair.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        {hair.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Hair Color</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_HAIR_COLORS.map((col) => {
                    const active = draft.hairColor === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => updateField('hairColor', col.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold ring-2 ring-emerald-500/20'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: col.base }}
                        />
                        <span>{col.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeCategory === 'style' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Glasses</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_GLASSES.map((g) => {
                    const active = draft.glasses === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => updateField('glasses', g.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Headwear &amp; Accessories</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_HATS.map((hat) => {
                    const active = draft.hat === hat.id;
                    return (
                      <button
                        key={hat.id}
                        type="button"
                        onClick={() => updateField('hat', hat.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        {hat.label}
                      </button>
                    );
                  })}
                  {SPECIAL_AVATAR_HATS.filter(
                    (hat) => unlockedCosmetics.includes(hat.id) || christmasSeasonActive || isAdmin
                  ).map((hat) => {
                    const isUnlocked = unlockedCosmetics.includes(hat.id) || isAdmin;
                    const active = draft.hat === hat.id;
                    return (
                      <button
                        key={hat.id}
                        type="button"
                        disabled={!isUnlocked}
                        title={
                          isUnlocked
                            ? hat.description
                            : `Available in Coin Shop until Dec 27, 2026 6:00 PM IST`
                        }
                        onClick={() => isUnlocked && updateField('hat', hat.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                          !isUnlocked
                            ? 'border-dashed border-rose-300 bg-rose-50/50 text-rose-800/75 cursor-not-allowed'
                            : active
                            ? 'border-rose-600 bg-rose-600 text-white ring-2 ring-rose-500/30 shadow-2xs cursor-pointer'
                            : 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 cursor-pointer'
                        }`}
                      >
                        {isUnlocked ? (
                          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        ) : (
                          <Lock className="w-3 h-3 text-rose-600 shrink-0" />
                        )}
                        <span>{hat.label}</span>
                        {!isUnlocked && (
                          <span className="text-[10px] font-normal text-rose-700">
                            (Shop · Dec 27)
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">Outfit</p>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_OUTFITS.map((o) => {
                      const active = draft.outfit === o.id;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => updateField('outfit', o.id)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                              : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          {o.label}
                        </button>
                      );
                    })}
                    {SPECIAL_AVATAR_OUTFITS.filter((o) => {
                      const isChristmasOutfit =
                        o.id === 'santa_claus_suit' || o.id === 'reindeer_knit_suit';
                      if (!isChristmasOutfit) return true;
                      return unlockedCosmetics.includes(o.id) || christmasSeasonActive || isAdmin;
                    }).map((o) => {
                      const isUnlocked = unlockedCosmetics.includes(o.id) || isAdmin;
                      const isChristmasOutfit =
                        o.id === 'santa_claus_suit' || o.id === 'reindeer_knit_suit';
                      const active = draft.outfit === o.id;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          disabled={!isUnlocked}
                          title={
                            isUnlocked
                              ? o.description
                              : isChristmasOutfit
                              ? 'Available in Coin Shop until Dec 27, 2026 6:00 PM IST'
                              : `Unlocks after 00:00 Jan 1, 2027 (${o.unlockBadge})`
                          }
                          onClick={() => isUnlocked && updateField('outfit', o.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                            !isUnlocked
                              ? isChristmasOutfit
                                ? 'border-dashed border-rose-300 bg-rose-50/50 text-rose-800/75 cursor-not-allowed'
                                : 'border-dashed border-amber-300 bg-amber-50/50 text-amber-800/70 cursor-not-allowed'
                              : active
                              ? isChristmasOutfit
                                ? 'border-rose-600 bg-rose-600 text-white ring-2 ring-rose-500/30 shadow-2xs cursor-pointer'
                                : 'border-amber-500 bg-slate-900 text-amber-300 ring-2 ring-amber-400/30 shadow-2xs cursor-pointer'
                              : isChristmasOutfit
                              ? 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 cursor-pointer'
                              : 'border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 cursor-pointer'
                          }`}
                        >
                          {isUnlocked ? (
                            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : (
                            <Lock
                              className={`w-3 h-3 shrink-0 ${
                                isChristmasOutfit ? 'text-rose-600' : 'text-amber-600'
                              }`}
                            />
                          )}
                          <span>{o.label}</span>
                          {!isUnlocked && (
                            <span
                              className={`text-[10px] font-normal ${
                                isChristmasOutfit ? 'text-rose-700' : 'text-amber-700'
                              }`}
                            >
                              ({o.unlockBadge})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">Outfit Color</p>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_OUTFIT_COLORS.map((col) => {
                      const active = draft.outfitColor === col.id;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => updateField('outfitColor', col.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold ring-2 ring-emerald-500/20'
                              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: col.base }}
                          />
                          <span>{col.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
