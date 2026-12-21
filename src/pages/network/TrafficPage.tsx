import { Activity, ArrowDown, ArrowUp, Cable, Network } from "lucide-react";
import { Card } from "../../components/common/Card";
import { MetricTile } from "../../components/system/MetricTile";
import { NetworkFeedGuard } from "../../components/network/NetworkFeedGuard";
import { TrafficChart } from "../../components/network/TrafficChart";
import { useNetworkStore } from "../../stores/useNetworkStore";
import type { NetworkInterfaceInfo, NetworkSnapshot, NetworkTotals } from "../../types";
import {
  findPrimaryInterface,
  formatLinkSpeed,
  formatPacketCount,
  interfaceStatusLabel,
  interfaceStatusTone,
} from "../../utils/network";
import {
  formatBytes,
  formatBytesPerSecond,
  formatTimestampClock,
} from "../../utils/system";

function errorValueTone(count: number): string {
  return count > 0 ? "text-amber-300" : "text-zinc-200";
}

function PacketStat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
        {label}
      </dt>
      <dd className={`mt-0.5 font-mono text-sm tabular-nums ${tone ?? "text-zinc-200"}`}>
        {value}
      </dd>
    </div>
  );
}

function ActiveInterfaceCard({ iface }: { iface: NetworkInterfaceInfo | null }) {
  if (!iface) {
    return (
      <p className="text-sm text-zinc-400">
        No active non-loopback interface was detected. Connect a link or enable Wi-Fi to see its
        details here.
      </p>
    );
  }

  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Type</dt>
        <dd className="mt-0.5 text-zinc-200">
          {iface.kind} · {interfaceStatusLabel(iface)}
        </dd>
      </div>
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">IPv4</dt>
        <dd className="mt-0.5 break-all font-mono text-zinc-200">
          {iface.ipv4Addresses[0] ?? "—"}
        </dd>
      </div>
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">MAC</dt>
        <dd className="mt-0.5 break-all font-mono text-zinc-200">
          {iface.macAddress ?? "—"}
        </dd>
      </div>
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Link speed
        </dt>
        <dd className="mt-0.5 font-mono text-zinc-200">{formatLinkSpeed(iface.speedMbps)}</dd>
      </div>
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Download
        </dt>
        <dd className="mt-0.5 font-mono text-emerald-300 tabular-nums">
          {formatBytesPerSecond(iface.rxBytesPerSecond)}
        </dd>
      </div>
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Upload</dt>
        <dd className="mt-0.5 font-mono text-sky-300 tabular-nums">
          {formatBytesPerSecond(iface.txBytesPerSecond)}
        </dd>
      </div>
    </dl>
  );
}

function PacketStatisticsCard({ totals }: { totals: NetworkTotals }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      <PacketStat label="Received packets" value={formatPacketCount(totals.rxPackets)} />
      <PacketStat label="Transmitted packets" value={formatPacketCount(totals.txPackets)} />
      <PacketStat label="Total errors" value={(totals.rxErrors + totals.txErrors).toLocaleString("en-US")} tone={errorValueTone(totals.rxErrors + totals.txErrors)} />
      <PacketStat label="Receive errors" value={totals.rxErrors.toLocaleString("en-US")} tone={errorValueTone(totals.rxErrors)} />
      <PacketStat label="Transmit errors" value={totals.txErrors.toLocaleString("en-US")} tone={errorValueTone(totals.txErrors)} />
      <PacketStat label="Total drops" value={(totals.rxDropped + totals.txDropped).toLocaleString("en-US")} tone={errorValueTone(totals.rxDropped + totals.txDropped)} />
      <PacketStat label="Receive drops" value={totals.rxDropped.toLocaleString("en-US")} tone={errorValueTone(totals.rxDropped)} />
      <PacketStat label="Transmit drops" value={totals.txDropped.toLocaleString("en-US")} tone={errorValueTone(totals.txDropped)} />
    </dl>
  );
}

function PerInterfaceTable({ interfaces }: { interfaces: NetworkInterfaceInfo[] }) {
  if (interfaces.length === 0) {
    return (
      <p className="text-sm text-zinc-400">
        No network interfaces were reported by the operating system.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left text-xs">
        <caption className="sr-only">
          Per-interface network traffic, packet counters and error totals
        </caption>
        <thead>
          <tr className="border-b border-zinc-800">
            <th scope="col" className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Interface
            </th>
            <th scope="col" className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Status
            </th>
            <th scope="col" className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Download
            </th>
            <th scope="col" className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Upload
            </th>
            <th scope="col" className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Received
            </th>
            <th scope="col" className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Transmitted
            </th>
            <th scope="col" className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Packets RX / TX
            </th>
            <th scope="col" className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Errors / drops
            </th>
          </tr>
        </thead>
        <tbody>
          {interfaces.map((iface) => {
            const errors = iface.rxErrors + iface.txErrors;
            const drops = iface.rxDropped + iface.txDropped;
            return (
              <tr key={iface.name} className="border-t border-zinc-800/60 hover:bg-zinc-800/30">
                <td className="px-3 py-2 font-mono font-medium text-zinc-200">{iface.name}</td>
                <td className="px-3 py-2">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${interfaceStatusTone(iface)}`}
                  >
                    {interfaceStatusLabel(iface)}
                  </span>
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-300">
                  {formatBytesPerSecond(iface.rxBytesPerSecond)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-sky-300">
                  {formatBytesPerSecond(iface.txBytesPerSecond)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-200">
                  {formatBytes(iface.rxBytes)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-200">
                  {formatBytes(iface.txBytes)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-300">
                  {iface.rxPackets.toLocaleString("en-US")} / {iface.txPackets.toLocaleString("en-US")}
                </td>
                <td
                  className={`px-3 py-2 text-right font-mono tabular-nums ${
                    errors + drops > 0 ? "text-amber-300" : "text-zinc-300"
                  }`}
                >
                  {errors.toLocaleString("en-US")} / {drops.toLocaleString("en-US")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TrafficContent({ snapshot }: { snapshot: NetworkSnapshot }) {
  const history = useNetworkStore((state) => state.history);
  const totals = snapshot.totals;
  const primary = findPrimaryInterface(snapshot);
  const hasErrors = totals.rxErrors + totals.txErrors > 0;
  const hasDrops = totals.rxDropped + totals.txDropped > 0;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            Network traffic
          </div>
          <h2 className="mt-1 text-2xl font-semibold text-zinc-50">
            {formatBytesPerSecond(totals.rxBytesPerSecond)} down ·{" "}
            {formatBytesPerSecond(totals.txBytesPerSecond)} up
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Aggregate across non-loopback interfaces · primary {primary?.name ?? "none"}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Updated {formatTimestampClock(snapshot.timestampMs)} · refreshed every second
          </p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Download"
          icon={<ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytesPerSecond(totals.rxBytesPerSecond)}
          hint="Live inbound throughput"
          valueClassName="text-emerald-300"
        />
        <MetricTile
          label="Upload"
          icon={<ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytesPerSecond(totals.txBytesPerSecond)}
          hint="Live outbound throughput"
          valueClassName="text-sky-300"
        />
        <MetricTile
          label="Total received"
          icon={<ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytes(totals.rxBytes)}
          hint={`${formatPacketCount(totals.rxPackets)} · ${totals.rxErrors.toLocaleString("en-US")} errors`}
        />
        <MetricTile
          label="Total transmitted"
          icon={<ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytes(totals.txBytes)}
          hint={`${formatPacketCount(totals.txPackets)} · ${totals.txErrors.toLocaleString("en-US")} errors`}
        />
      </div>

      <Card
        title="Traffic history"
        icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
        action={<span className="text-xs text-zinc-400">Last 2 minutes · 1 s samples</span>}
      >
        <TrafficChart history={history} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Active interface"
          icon={<Network className="h-3.5 w-3.5" aria-hidden="true" />}
          action={
            primary ? (
              <span className="font-mono text-xs text-zinc-300">{primary.name}</span>
            ) : undefined
          }
        >
          <ActiveInterfaceCard iface={primary} />
        </Card>

        <Card
          title="Packet statistics"
          icon={<Cable className="h-3.5 w-3.5" aria-hidden="true" />}
          action={<span className="text-xs text-zinc-400">Non-loopback totals</span>}
        >
          <PacketStatisticsCard totals={totals} />
          {hasErrors || hasDrops ? (
            <p className="mt-3 text-xs text-amber-300" role="status">
              {hasErrors ? "Errors" : "Drops"} detected on non-loopback interfaces; see the
              per-interface table below.
            </p>
          ) : null}
        </Card>
      </div>

      <Card
        title="Per-interface traffic"
        icon={<Network className="h-3.5 w-3.5" aria-hidden="true" />}
        action={<span className="text-xs text-zinc-400">Rates update every second</span>}
      >
        <PerInterfaceTable interfaces={snapshot.interfaces} />
      </Card>
    </div>
  );
}

export function TrafficPage() {
  return (
    <NetworkFeedGuard>
      {(snapshot) => <TrafficContent snapshot={snapshot} />}
    </NetworkFeedGuard>
  );
}
