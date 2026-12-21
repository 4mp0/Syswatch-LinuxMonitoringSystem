import { Thermometer, RefreshCw, AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { getSensors } from "../../services/backend";
import type { SensorInfo } from "../../types";

export function SensorsPage() {
  const [sensors, setSensors] = useState<SensorInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSensors = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getSensors();
      setSensors(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load hardware sensors.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSensors();
  }, []);

  if (loading && sensors.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
              Hardware & Optimization
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Hardware Sensors</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Motherboard and CPU thermal sensors discovered through Linux hwmon.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSensors()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} />}

      {sensors && sensors.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sensors.map((sensor, idx) => {
            const isHigh = sensor.highThresholdCelsius && sensor.temperatureCelsius >= sensor.highThresholdCelsius;
            const isCrit = sensor.criticalThresholdCelsius && sensor.temperatureCelsius >= sensor.criticalThresholdCelsius;
            return (
              <div
                key={idx}
                className={`rounded-xl border p-5 transition-colors ${
                  isCrit
                    ? "border-rose-500/50 bg-rose-500/10"
                    : isHigh
                    ? "border-amber-500/50 bg-amber-500/10"
                    : "border-zinc-800/80 bg-zinc-900/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    {sensor.name}
                  </span>
                  {(isHigh || isCrit) && (
                    <span className="inline-flex items-center gap-1 text-xs text-rose-400 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {isCrit ? "Critical" : "High"}
                    </span>
                  )}
                </div>
                <h3 className="mt-2 text-sm font-medium text-zinc-200">{sensor.label}</h3>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold text-zinc-50">
                    {sensor.temperatureCelsius.toFixed(1)}°C
                  </span>
                </div>
                {(sensor.highThresholdCelsius !== null || sensor.criticalThresholdCelsius !== null) && (
                  <div className="mt-4 flex items-center justify-between text-xs text-zinc-400 border-t border-zinc-800/80 pt-3">
                    <span>High: {sensor.highThresholdCelsius !== null ? `${sensor.highThresholdCelsius}°C` : "—"}</span>
                    <span>Crit: {sensor.criticalThresholdCelsius !== null ? `${sensor.criticalThresholdCelsius}°C` : "—"}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-zinc-800 px-4 py-12 text-center text-sm text-zinc-400">
          No hardware thermal sensors (`hwmon`) were discovered on this host.
        </div>
      )}
    </div>
  );
}
