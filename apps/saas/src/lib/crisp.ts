export function chatEnabled(production: boolean, developmentOptIn: unknown) {
  return production || developmentOptIn === "true";
}

export type CrispWindow = { $crisp?: unknown[]; CRISP_WEBSITE_ID?: string };

/** The widget owns document-level state and must be installed at most once. */
export function installCrisp(id: string, target: CrispWindow, document: Document) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return;
  if (document.querySelector('script[src="https://client.crisp.chat/l.js"]')) return;
  target.$crisp ??= [];
  target.CRISP_WEBSITE_ID = id;
  const script = document.createElement("script");
  script.src = "https://client.crisp.chat/l.js";
  script.async = true;
  script.dataset.sextantChat = "crisp";
  script.onerror = () => script.remove();
  document.head.appendChild(script);
}
