import { CheckCircle2, Save, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { PageSkeleton } from "../components/common/PageSkeleton";
import { getAnalyticsSettings, saveAnalyticsSettings } from "../services/backend";
import type { AppSettings } from "../types";

const DEFAULT_SETTINGS: AppSettings = {
  collectionIntervalSecs: 1,
  retentionDays: 7,
  cpuWarningPercent: 80,
  cpuCriticalPercent: 95,
  memoryWarningPercent: 85,
  memoryCriticalPercent: 95,
  logLevel: "info",
};

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAnalyticsSettings()
      .then((value) => { if (active) setSettings(value); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load settings.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const thresholdsValid = settings.cpuWarningPercent < settings.cpuCriticalPercent
    && settings.memoryWarningPercent < settings.memoryCriticalPercent;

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
    </div>
  );
}
