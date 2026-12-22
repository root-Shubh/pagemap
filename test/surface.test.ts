import { describe, expect, it, vi } from "vitest";
import { openPanel, type Browser } from "../src/surface";

const desktop = "Mozilla/5.0 (Windows NT 10.0) Chrome/140";
const make = (extra: Partial<Browser>) => ({
  userAgent: desktop,
  openTab: vi.fn(),
  panelUrl: (q: string) => `ext://panel${q}`,
  ...extra,
});
const tab = { id: 7, windowId: 1 };

describe("openPanel", () => {
  it("uses the side panel where there is one", () => {
    const sidePanel = { open: vi.fn(async () => {}) };
    const browser = make({ sidePanel });
    openPanel(browser, tab);
    expect(sidePanel.open).toHaveBeenCalledWith({ windowId: 1 });
    expect(browser.openTab).not.toHaveBeenCalled();
  });
  it("uses Firefox's sidebar", () => {
    const sidebar = { open: vi.fn(async () => {}) };
    openPanel(make({ firefoxSidebar: sidebar }), tab);
    expect(sidebar.open).toHaveBeenCalled();
  });
  it("opens a tab on phones, even if a side panel API exists", () => {
    const sidePanel = { open: vi.fn(async () => {}) };
    const browser = make({ userAgent: "Mozilla/5.0 (Linux; Android 15) Mobile", sidePanel });
    openPanel(browser, tab);
    expect(sidePanel.open).not.toHaveBeenCalled();
    expect(browser.openTab).toHaveBeenCalledWith("ext://panel?tabId=7");
  });
  it("falls back to a tab when the side panel fails", async () => {
    const browser = make({ sidePanel: { open: async () => Promise.reject(new Error("no")) } });
    openPanel(browser, tab);
    await vi.waitFor(() => expect(browser.openTab).toHaveBeenCalled());
  });
});
