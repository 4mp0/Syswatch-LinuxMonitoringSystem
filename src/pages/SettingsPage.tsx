import { CheckCircle2, Save, Settings, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { PageSkeleton } from "../components/common/PageSkeleton";
import {
  getAnalyticsSettings,
  getGuardianSettings,
  previewGuardianVoice,
  saveAnalyticsSettings,
  saveGuardianSettings,
} from "../services/backend";
import type { AppSettings, GuardianSettings } from "../types";

const DEFAULT_SETTINGS: AppSettings = {
  collectionIntervalSecs: 1,
  retentionDays: 7,
  cpuWarningPercent: 80,
  cpuCriticalPercent: 95,
  memoryWarningPercent: 85,
  memoryCriticalPercent: 95,
  logLevel: "info",
};

const DEFAULT_GUARDIAN_SETTINGS: GuardianSettings = {
  enabled: true,
  ttsEnabled: false,
  warningPercent: 85,
  criticalPercent: 95,
  cooldownSecs: 300,
  voiceCommand: "",
};

function guardianSettingsValid(settings: GuardianSettings): boolean {
  return (
    Number.isFinite(settings.warningPercent) &&
    Number.isFinite(settings.criticalPercent) &&
    Number.isFinite(settings.cooldownSecs) &&
    settings.warningPercent >= 1 &&
    settings.warningPercent <= 99 &&
    settings.criticalPercent >= 1 &&
    settings.criticalPercent <= 100 &&
    settings.warningPercent < settings.criticalPercent &&
    Number.isInteger(settings.cooldownSecs) &&
    settings.cooldownSecs >= 10 &&
    settings.cooldownSecs <= 86_400 &&
    settings.voiceCommand.length <= 200 &&
    !/[\r\n\0]/.test(settings.voiceCommand)
  );
}

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [guardian, setGuardian] = useState<GuardianSettings>(DEFAULT_GUARDIAN_SETTINGS);
  const [guardianSaving, setGuardianSaving] = useState(false);
  const [guardianSaved, setGuardianSaved] = useState(false);
  const [guardianError, setGuardianError] = useState<string | null>(null);
  const [voiceTesting, setVoiceTesting] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([getAnalyticsSettings(), getGuardianSettings()]).then(
      ([analyticsResult, guardianResult]) => {
        if (!active) {
          return;
        }
        if (analyticsResult.status === "fulfilled") {
          setSettings(analyticsResult.value);
        } else {
          setError(
            analyticsResult.reason instanceof Error
              ? analyticsResult.reason.message
              : "Unable to load settings.",
          );
        }
        if (guardianResult.status === "fulfilled") {
          setGuardian(guardianResult.value);
        } else {
          setGuardianError(
            guardianResult.reason instanceof Error
              ? guardianResult.reason.message
              : "Unable to load RAM guardian settings.",
          );
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const thresholdsValid =
    settings.cpuWarningPercent < settings.cpuCriticalPercent &&
    settings.memoryWarningPercent < settings.memoryCriticalPercent;
  const guardianValid = guardianSettingsValid(guardian);

  const setNumber = (key: keyof AppSettings, value: string) => {
    setSettings((current) => ({ ...current, [key]: Number(value) }));
    setSaved(false);
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      setSettings(await saveAnalyticsSettings(settings));
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const updateGuardian = <K extends keyof GuardianSettings>(
    key: K,
    value: GuardianSettings[K],
  ) => {
    setGuardian((current) => ({ ...current, [key]: value }));
    setGuardianSaved(false);
  };

  const saveGuardian = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setGuardianSaving(true);
    setGuardianSaved(false);
    setGuardianError(null);
    setVoiceNotice(null);
    try {
      setGuardian(await saveGuardianSettings(guardian));
      setGuardianSaved(true);
    } catch (cause) {
      setGuardianError(
        cause instanceof Error ? cause.message : "Unable to save RAM guardian settings.",
      );
    } finally {
      setGuardianSaving(false);
    }
  };

  const testVoice = async () => {
    setVoiceTesting(true);
    setVoiceNotice(null);
    setGuardianError(null);
    try {
      const engine = await previewGuardianVoice(guardian);
      setVoiceNotice(`Voice test sent via ${engine}.`);
    } catch (cause) {
      setGuardianError(cause instanceof Error ? cause.message : "Unable to test voice output.");
    } finally {
      setVoiceTesting(false);
    }
  };

  if (loading) return <PageSkeleton />;

  const thresholdFields = [
    ["cpuWarningPercent", "CPU warning (%)", 1, 99],
    ["cpuCriticalPercent", "CPU critical (%)", 1, 100],
    ["memoryWarningPercent", "Memory warning (%)", 1, 99],
    ["memoryCriticalPercent", "Memory critical (%)", 1, 100],
  ] as const;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <Settings className="h-3.5 w-3.5" aria-hidden="true" /> Application Settings
        </div>
        <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Configuration</h2>
        <p className="mt-1 text-sm text-zinc-400">Set analytics retention and live alert thresholds. The collection interval updates system metrics sampling; network sampling remains independent at one second. Log verbosity updates the active logger when saved.</p>
      </section>

      {error && <ErrorBanner message={error} />}
      {saved && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300"><CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Settings saved successfully.</div>}

      <form onSubmit={(event) => void save(event)} className="space-y-6">
        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
          <h3 className="text-base font-semibold text-zinc-100">Collection &amp; Retention</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="collection-interval" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">Collection interval</label>
              <select id="collection-interval" value={settings.collectionIntervalSecs} onChange={(event) => setNumber("collectionIntervalSecs", event.target.value)} className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
                <option value={1}>1 second</option><option value={2}>2 seconds</option><option value={5}>5 seconds</option><option value={10}>10 seconds</option>
              </select>
              <p className="mt-1 text-xs text-zinc-400">Controls CPU and memory sampling. Disk details refresh about every 10 seconds; network sampling stays at one second.</p>
            </div>
            <div>
              <label htmlFor="retention-days" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">History retention (days)</label>
              <input id="retention-days" required type="number" min={1} max={365} value={settings.retentionDays} onChange={(event) => setNumber("retentionDays", event.target.value)} className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400" />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
          <h3 className="text-base font-semibold text-zinc-100">Alert Thresholds</h3>
          <p className="text-sm text-zinc-400">Warning must be lower than critical. Live CPU and memory samples are evaluated automatically and recorded when thresholds are crossed.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {thresholdFields.map(([key, label, min, max]) => (
              <div key={key}>
                <label htmlFor={key} className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">{label}</label>
                <input id={key} required type="number" min={min} max={max} step="any" value={settings[key]} onChange={(event) => setNumber(key, event.target.value)} className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400" />
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
          <h3 className="text-base font-semibold text-zinc-100">Logging verbosity</h3>
          <div>
            <label htmlFor="log-level" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">Tracing log level</label>
            <select id="log-level" value={settings.logLevel} onChange={(event) => { setSettings((current) => ({ ...current, logLevel: event.target.value as AppSettings["logLevel"] })); setSaved(false); }} className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:w-1/2">
              <option value="error">Error</option><option value="warn">Warning</option><option value="info">Info</option><option value="debug">Debug</option><option value="trace">Trace</option>
            </select>
            <p className="mt-1 text-xs text-zinc-400">Applies to the active tracing logger immediately after settings are saved.</p>
          </div>
        </section>

        {!thresholdsValid && <p role="alert" className="text-sm text-rose-300">Each warning threshold must be lower than its critical threshold.</p>}
        <button type="submit" disabled={saving || !thresholdsValid} className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/20 px-5 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-50">
          <Save className="h-4 w-4" aria-hidden="true" /> {saving ? "Saving…" : "Save Configuration"}
        </button>
      </form>

      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> RAM Guardian &amp; Voice
        </div>
        <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Memory watchdog and voice warnings</h2>
        <p className="mt-1 text-sm text-zinc-400">
          The background guardian watches RAM, finds memory-hungry dev servers and databases, and can
          speak warnings. Voice output is opt-in; auto-detection tries spd-say, espeak-ng, espeak and
          festival.
        </p>
      </section>

      {guardianError && <ErrorBanner title="RAM Guardian error" message={guardianError} />}
      {guardianSaved && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> RAM guardian settings saved successfully.
        </div>
      )}
      {voiceNotice && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> {voiceNotice}
        </div>
      )}

      <form onSubmit={(event) => void saveGuardian(event)} className="space-y-6">
        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
          <h3 className="text-base font-semibold text-zinc-100">Guardian behavior</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-sm text-zinc-200">
              <input
                id="guardian-enabled"
                type="checkbox"
                checked={guardian.enabled}
                onChange={(event) => updateGuardian("enabled", event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-500"
              />
              <span>
                <span className="block font-medium">Enable RAM guardian</span>
                <span className="mt-0.5 block text-xs text-zinc-400">
                  Detect background servers and evaluate memory thresholds in the background.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-sm text-zinc-200">
              <input
                id="guardian-tts-enabled"
                type="checkbox"
                checked={guardian.ttsEnabled}
                onChange={(event) => updateGuardian("ttsEnabled", event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-500"
              />
              <span>
                <span className="block font-medium">Speak RAM warnings (TTS)</span>
                <span className="mt-0.5 block text-xs text-zinc-400">
                  Use the local speech engine to dictate warning and critical memory events.
                </span>
              </span>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="guardian-warning" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">Warning threshold (%)</label>
              <input
                id="guardian-warning"
                required
                type="number"
                min={1}
                max={99}
                step="any"
                value={guardian.warningPercent}
                onChange={(event) => updateGuardian("warningPercent", Number(event.target.value))}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="guardian-critical" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">Critical threshold (%)</label>
              <input
                id="guardian-critical"
                required
                type="number"
                min={1}
                max={100}
                step="any"
                value={guardian.criticalPercent}
                onChange={(event) => updateGuardian("criticalPercent", Number(event.target.value))}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="guardian-cooldown" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">Repeat cooldown (seconds)</label>
              <input
                id="guardian-cooldown"
                required
                type="number"
                min={10}
                max={86400}
                step={1}
                value={guardian.cooldownSecs}
                onChange={(event) => updateGuardian("cooldownSecs", Number(event.target.value))}
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="guardian-voice-command" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">Custom voice command (optional)</label>
            <input
              id="guardian-voice-command"
              type="text"
              maxLength={200}
              value={guardian.voiceCommand}
              onChange={(event) => updateGuardian("voiceCommand", event.target.value)}
              placeholder="Auto-detect with clear defaults (spd-say, espeak-ng, espeak, festival)"
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            />
            <p className="mt-1 text-xs text-zinc-400">
              Leave empty to auto-detect. Built-in espeak defaults use American English, 140 wpm,
              lower pitch, and word gaps for clearer speech. For a custom command, arguments are split
              without a shell; the warning text is appended as the last argument unless the command
              includes a <code className="rounded bg-zinc-900 px-1">{"{text}"}</code> placeholder.
              Example: <code className="rounded bg-zinc-900 px-1">espeak-ng -v en-us -s 140 -g 4</code>.
              Slower speech is clearer; avoid going much below 140 wpm.
            </p>
          </div>

          {!guardianValid && (
            <p role="alert" className="text-sm text-rose-300">
              Warning must be lower than critical, cooldown must be 10–86400 whole seconds, and the
              voice command must be at most 200 characters without line breaks.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={guardianSaving || !guardianValid}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/20 px-5 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" /> {guardianSaving ? "Saving…" : "Save RAM Guardian Settings"}
            </button>
            <button
              type="button"
              onClick={() => void testVoice()}
              disabled={voiceTesting || !guardianValid}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" /> {voiceTesting ? "Testing voice…" : "Test voice"}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
