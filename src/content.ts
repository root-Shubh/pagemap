import { extractPage } from "./extract/page";

// Injected on demand. The side panel calls this after injecting the file.
(globalThis as unknown as { __pagemapExtract: () => unknown }).__pagemapExtract = () =>
  extractPage(document, location.href, String(getSelection() ?? ""));
