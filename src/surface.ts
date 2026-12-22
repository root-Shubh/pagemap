// Where the panel opens differs by browser: a side panel (Chrome, Edge, Brave),
// a sidebar (Firefox desktop) or a normal tab (phones, and anything with neither).

export interface Browser {
  userAgent: string;
  sidePanel?: { open(options: { windowId: number }): Promise<void> };
  firefoxSidebar?: { open(): Promise<void> };
  openTab(url: string): void;
  panelUrl(query: string): string;
}

export const isPhone = (userAgent: string): boolean => /Android|iPhone|iPad|Mobile/.test(userAgent);

/** Must be called straight from the click, with no await before it. */
export function openPanel(browser: Browser, tab: { id?: number; windowId?: number }): void {
  const asTab = () => browser.openTab(browser.panelUrl(`?tabId=${tab.id}`));
  if (isPhone(browser.userAgent)) asTab();
  else if (browser.sidePanel && tab.windowId !== undefined) {
    void browser.sidePanel.open({ windowId: tab.windowId }).catch(asTab);
  } else if (browser.firefoxSidebar) void browser.firefoxSidebar.open().catch(asTab);
  else asTab();
}
