import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROUTE,
  NAVIGATION,
  findNavEntry,
  milestoneLabel,
  type RouteId,
} from "./navigation";

function allItems() {
  return NAVIGATION.flatMap((section) => section.items.map((item) => ({ section, item })));
}

describe("navigation model", () => {
  it("exposes unique route ids and a matching lookup index", () => {
    const ids = allItems().map(({ item }) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { item, section } of allItems()) {
      expect(findNavEntry(item.id)).toEqual({ item, section });
    }
  });

  it("matches the sidebar layout from the specification", () => {
    expect(NAVIGATION.map((section) => section.label || "(root)")).toEqual([
      "(root)",
      "System",
      "Network",
      "Diagnostics",
      "Security",
      "Analytics",
      "(root)",
    ]);

    expect(allItems().map(({ item }) => item.label)).toEqual([
      "Overview",
      "CPU",
      "Memory",
      "Storage",
      "Processes",
      "Sensors",
      "RAM Guardian",
      "Interfaces",
      "Traffic",
      "Connections",
      "Routing",
      "Ping",
      "DNS Lookup",
      "TCP Test",
      "HTTP Check",
      "Tracepath",
      "Listening Ports",
      "Firewall",
      "Alerts",
      "Settings",
      "About",
    ]);
  });

  it("defines 21 routes in uniquely identified sections", () => {
    expect(allItems()).toHaveLength(21);
    const sectionIds = NAVIGATION.map((section) => section.id);
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
    for (const item of allItems().map(({ item }) => item)) {
      expect(["M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8"]).toContain(item.milestone);
    }
  });

  it("marks every implemented route as available", () => {
    const available = allItems()
      .filter(({ item }) => item.available)
      .map(({ item }) => item.id);
    expect(available).toEqual([
      "overview",
      "system.cpu",
      "system.memory",
      "system.storage",
      "system.processes",
      "system.sensors",
      "system.guardian",
      "network.interfaces",
      "network.traffic",
      "network.connections",
      "network.routing",
      "diagnostics.ping",
      "diagnostics.dns",
      "diagnostics.tcp",
      "diagnostics.http",
      "diagnostics.tracepath",
      "security.ports",
      "security.firewall",
      "analytics.alerts",
      "settings",
      "about",
    ]);
  });

  it("starts on the overview route", () => {
    expect(DEFAULT_ROUTE).toBe("overview");
    expect(findNavEntry(DEFAULT_ROUTE)?.item.available).toBe(true);
  });

  it("formats milestone labels", () => {
    expect(milestoneLabel("M2")).toBe("Milestone 2 — System Monitoring");
    expect(milestoneLabel("M3")).toBe("Milestone 3 — Network Monitoring");
    expect(milestoneLabel("M6")).toBe("Milestone 6 — Database & Analytics");
  });

  it("returns undefined for unknown routes", () => {
    expect(findNavEntry("does.not.exist" as RouteId)).toBeUndefined();
  });
});
