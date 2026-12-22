// The click grants access to the current tab (activeTab) and opens the panel beside it.
chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId !== undefined) void chrome.sidePanel.open({ windowId: tab.windowId });
  void chrome.runtime.sendMessage({ type: "pagemap:refresh" }).catch(() => undefined);
});
