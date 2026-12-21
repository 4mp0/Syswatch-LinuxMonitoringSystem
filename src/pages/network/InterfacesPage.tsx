import {
  ArrowDown,
  ArrowUp,
  Cable,
  CircleDot,
  Network,
  Waypoints,
  Wifi,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { MetricTile } from "../../components/system/MetricTile";
import { NetworkFeedGuard } from "../../components/network/NetworkFeedGuard";
import type { NetworkInterfaceInfo, NetworkSnapshot } from "../../types";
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

function interfaceIcon(kind: NetworkInterfaceInfo["kind"]): LucideIcon {
  switch (kind) {
    case "Wireless":
      return Wifi;
    case "Ethernet":
      return Cable;
    case "Virtual":
      return Waypoints;
    case "Unknown":
      return Network;
    default:
      return CircleDot;
  }
}

function AddressList({ label, addresses }: { label: string; addresses: string[] }) {
  return (
    <div>
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</h4>
      {addresses.length > 0 ? (
        <ul className="mt-1 space-y-0.5">
          {addresses.map((address) => (
            <li key={address} className="break-all font-mono text-xs text-zinc-200">
              {address}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-zinc-400">None</p>
      )}
    </div>
  );
}

function InterfaceCard({
  iface,
  isPrimary,
}: {
  iface: NetworkInterfaceInfo;
  isPrimary: boolean;
}) {
  const Icon = interfaceIcon(iface.kind);
  const statusLabel = interfaceStatusLabel(iface);
  const statusTone = interfaceStatusTone(iface);
  const errorTone = (count: number) => (count > 0 ? "text-amber-300" : "text-zinc-200");

  return (
    <article
      aria-label={`Interface ${iface.name}`}
      className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/70 text-zinc-300">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-2 font-mono text-sm font-semibold text-zinc-100">
              <span className="min-w-0 break-all" title={iface.name}>
                {iface.name}
              </span>
              {isPrimary ? (
                <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                  Primary
                </span>
              ) : null}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              {iface.kind} · operstate {iface.operState}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${statusTone}`}
        >
          {statusLabel}
        </span>
      </header>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">MAC address</dt>
          <dd className="mt-0.5 break-all font-mono text-zinc-200">
            {iface.macAddress ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Link speed</dt>
          <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">
            {formatLinkSpeed(iface.speedMbps)}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">MTU</dt>
          <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">
            {iface.mtu !== null ? `${iface.mtu} bytes` : "—"}
          </dd>
        </div>
      </dl>

      <div className="mt-4 grid gap-3 border-t border-zinc-800/60 pt-3 sm:grid-cols-2">
        <AddressList label="IPv4" addresses={iface.ipv4Addresses} />
        <AddressList label="IPv6" addresses={iface.ipv6Addresses} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800/60 pt-3">
        <div>
          <dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
            Download
          </dt>
          <dd className="mt-1 font-mono text-sm font-semibold text-zinc-100 tabular-nums">
            {formatBytesPerSecond(iface.rxBytesPerSecond)}
          </dd>
          <dd className="mt-0.5 text-xs text-zinc-400">
            {formatBytes(iface.rxBytes)} received · {formatPacketCount(iface.rxPackets)}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
            <ArrowUp className="h-3 w-3" aria-hidden="true" />
            Upload
          </dt>
          <dd className="mt-1 font-mono text-sm font-semibold text-zinc-100 tabular-nums">
            {formatBytesPerSecond(iface.txBytesPerSecond)}
          </dd>
          <dd className="mt-0.5 text-xs text-zinc-400">
            {formatBytes(iface.txBytes)} transmitted · {formatPacketCount(iface.txPackets)}
          </dd>
        </div>
      </dl>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-zinc-800/60 pt-3 text-xs sm:grid-cols-4">
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Receive errors</dt>
          <dd className={`mt-0.5 font-mono tabular-nums ${errorTone(iface.rxErrors)}`}>
            {iface.rxErrors.toLocaleString("en-US")}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Transmit errors</dt>
          <dd className={`mt-0.5 font-mono tabular-nums ${errorTone(iface.txErrors)}`}>
            {iface.txErrors.toLocaleString("en-US")}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Receive drops</dt>
          <dd className={`mt-0.5 font-mono tabular-nums ${errorTone(iface.rxDropped)}`}>
            {iface.rxDropped.toLocaleString("en-US")}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Transmit drops</dt>
          <dd className={`mt-0.5 font-mono tabular-nums ${errorTone(iface.txDropped)}`}>
            {iface.txDropped.toLocaleString("en-US")}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function InterfacesContent({ snapshot }: { snapshot: NetworkSnapshot }) {
  const interfaces = snapshot.interfaces;
  const primary = findPrimaryInterface(snapshot);
  const upCount = interfaces.filter((iface) => iface.isUp).length;
  const downCount = interfaces.length - upCount;
  const primaryHint = primary
    ? `${primary.kind} · ${primary.ipv4Addresses[0] ?? primary.macAddress ?? interfaceStatusLabel(primary)}`
    : "No active non-loopback interface";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            Network
          </div>
          <h2 className="mt-1 text-2xl font-semibold text-zinc-50">
            {interfaces.length} {interfaces.length === 1 ? "interface" : "interfaces"} detected
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            {upCount} up · {downCount} down · primary {primary?.name ?? "none"}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Updated {formatTimestampClock(snapshot.timestampMs)} · refreshed every second
          </p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Interfaces"
          icon={<Network className="h-3.5 w-3.5" aria-hidden="true" />}
          value={String(interfaces.length)}
          hint={`${upCount} up · ${downCount} down`}
        />
        <MetricTile
          label="Primary interface"
          icon={<Cable className="h-3.5 w-3.5" aria-hidden="true" />}
          value={primary?.name ?? "—"}
          hint={primaryHint}
          valueClassName={primary ? "text-zinc-50" : "text-zinc-400"}
        />
        <MetricTile
          label="Download"
          icon={<ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytesPerSecond(snapshot.totals.rxBytesPerSecond)}
          hint={`${formatBytes(snapshot.totals.rxBytes)} received`}
          valueClassName="text-emerald-300"
        />
        <MetricTile
          label="Upload"
          icon={<ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytesPerSecond(snapshot.totals.txBytesPerSecond)}
          hint={`${formatBytes(snapshot.totals.txBytes)} transmitted`}
          valueClassName="text-sky-300"
        />
      </div>

      <section aria-label="Detected interfaces" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Detected interfaces
          </h2>
          <span className="text-xs text-zinc-400">
            Counters exclude loopback from dashboard totals
          </span>
        </div>
        {interfaces.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 px-4 py-10 text-center text-sm text-zinc-400">
            No network interfaces were reported by the operating system.
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {interfaces.map((iface) => (
              <InterfaceCard
                key={iface.name}
                iface={iface}
                isPrimary={primary?.name === iface.name}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function InterfacesPage() {
  return (
    <NetworkFeedGuard>
      {(snapshot) => <InterfacesContent snapshot={snapshot} />}
    </NetworkFeedGuard>
  );
}
