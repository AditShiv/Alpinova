import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface MobileDownloadButtonProps {
  variant?: 'hero' | 'toolbar';
}

export const MobileDownloadButton: React.FC<MobileDownloadButtonProps> = ({
  variant = 'toolbar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  if (isInstalled) {
    return null;
  }

  const appOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://alpinova.app';

  const bubblewrapCommand = `npm i -g @bubblewrap/cli && bubblewrap init --manifest=${appOrigin}/manifest.webmanifest && bubblewrap build`;

  function handleDownloadTwaManifest() {
    const twaManifest = {
      packageId: 'app.alpinova.mobile',
      host: appOrigin.replace(/^https?:\/\//, ''),
      name: 'Alpinova™',
      launcherName: 'Alpinova™',
      display: 'standalone',
      themeColor: '#059669',
      navigationColor: '#059669',
      backgroundColor: '#F8FAFC',
      enableNotifications: false,
      startUrl: '/',
      iconUrl: `${appOrigin}/pwa-512x512.png`,
      maskableIconUrl: `${appOrigin}/pwa-maskable-512x512.png`,
      splashScreenFadeOutDuration: 300,
      signingKey: {
        path: './android.keystore',
        alias: 'android',
      },
      appVersionName: '1.0.0',
      appVersionCode: 1,
      fallbackType: 'customtabs',
      webManifestUrl: `${appOrigin}/manifest.webmanifest`,
    };

    const blob = new Blob([JSON.stringify(twaManifest, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'twa-manifest.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleCopyCommand() {
    try {
      await navigator.clipboard.writeText(bubblewrapCommand);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // clipboard blocked
    }
  }

  async function handlePrimaryInstallClick() {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) setModalOpen(false);
      return;
    }
    setModalOpen(true);
  }

  return (
    <>
      {variant === 'hero' ? (
        <button
          type="button"
          onClick={handlePrimaryInstallClick}
          className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-emerald-600" />
          Download Mobile App (APK / PWA)
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePrimaryInstallClick}
          className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold hover:underline font-sans whitespace-nowrap shrink-0 cursor-pointer"
          title="Install Alpinova™ on Android or iOS, or export APK build config"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Get Mobile App</span>
        </button>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-emerald-600 shrink-0" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Install Alpinova™ on Mobile
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close mobile download modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              {/* Option 1: Instant Android WebAPK / iOS Home Screen Install */}
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    Option 1 · Instant Mobile App Install (WebAPK)
                  </p>
                  <span className="text-xs font-mono font-semibold text-emerald-700">
                    Recommended
                  </span>
                </div>

                {isInstallable ? (
                  <button
                    type="button"
                    onClick={handlePrimaryInstallClick}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Install App to Device Now
                  </button>
                ) : isIOS ? (
                  <ol className="space-y-1.5 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
                    <li>Open this page in <strong>Safari</strong> on your iPhone or iPad.</li>
                    <li>Tap the <strong>Share</strong> icon in the bottom toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  </ol>
                ) : (
                  <div className="space-y-2 text-xs text-slate-700 leading-relaxed">
                    <p>
                      Android Chrome installs Alpinova™ directly as a standalone <strong>WebAPK</strong> with offline support and a home-screen icon:
                    </p>
                    <ol className="space-y-1 list-decimal list-inside">
                      <li>Open the app URL directly in <strong>Chrome on Android</strong> (outside embedded preview frames).</li>
                      <li>Tap the <strong>⋮ menu</strong> &rarr; <strong>Install app</strong> (or <strong>Add to Home screen</strong>).</li>
                    </ol>
                  </div>
                )}

                <div className="flex items-center gap-2 text-xs text-emerald-800 pt-1">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Runs fullscreen offline and syncs with your cloud account.</span>
                </div>
              </div>

              {/* Option 2: Build Standalone Signed .APK Package */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center gap-2 text-slate-900 font-semibold">
                  <Terminal className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>Option 2 · Package Standalone Android .APK</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Compiling a signed <code>.apk</code> binary requires the Android SDK &amp; Gradle build tools locally. Download the pre-configured Trusted Web Activity manifest and run Google&apos;s Bubblewrap CLI to generate an installable <code>app-release-signed.apk</code>:
                </p>

                <div className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {bubblewrapCommand}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadTwaManifest}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download twa-manifest.json
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCommand}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCmd ? 'Copied CLI Command' : 'Copy Build Command'}
                  </button>
                  <a
                    href={`${appOrigin}/manifest.webmanifest`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline ml-auto"
                  >
                    <span>Web Manifest</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
