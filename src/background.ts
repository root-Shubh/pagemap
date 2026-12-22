import { openPanel } from "./surface";

const firefox = (globalThis as { browser?: { sidebarAction?: { open(): Promise<void> } } }).browser;

// The click grants access to the current tab (activeTab) and opens the panel.
chrome.action.onClicked.addListener((tab) => {
  openPanel(
    {
      userAgent: navigator.userAgent,
      sidePanel: chrome.sidePanel,
      firefoxSidebar: firefox?.sidebarAction,
      openTab: (url) => void chrome.tabs.create({ url }),
      panelUrl: (query) => chrome.runtime.getURL(`sidepanel.html${query}`),
    },
    tab,
  );
  // Tells an already open panel to read this tab again.
  void chrome.runtime.sendMessage({ type: "pagemap:refresh" }).catch(() => undefined);
});
