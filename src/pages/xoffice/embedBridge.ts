/**
 * [OfficeX Universal Micro-Frontend postMessage Bridge]
 * Enables ANY external platform (Vue, Angular, ASP.NET, Java, PHP, Core Banking, LMS)
 * to embed OfficeX via <iframe src="https://office.dehoc.vn/officex/embed" />
 * and exchange documents/commands securely via window.postMessage.
 */

export type OfficeXInboundMessage =
  | { type: 'officex:set-content'; title?: string; content: string }
  | { type: 'officex:get-content'; requestId?: string }
  | { type: 'officex:open-secvault' };

export type OfficeXOutboundMessage =
  | { type: 'officex:ready'; version: string }
  | { type: 'officex:content'; requestId?: string; title: string; content: string }
  | { type: 'officex:change'; title: string; content: string };

export interface OfficeXBridgeHandlers {
  onSetContent: (content: string, title?: string) => void;
  getSnapshot: () => { title: string; content: string };
  onOpenSecVault: () => void;
}

export function attachOfficeXEmbedBridge(handlers: OfficeXBridgeHandlers): () => void {
  if (typeof window === 'undefined' || window.parent === window) return () => {};

  const postToHost = (msg: OfficeXOutboundMessage) => {
    try {
      window.parent.postMessage(msg, '*');
    } catch {}
  };

  const onMessage = (ev: MessageEvent) => {
    const data = ev.data as OfficeXInboundMessage | null;
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
    if (!data.type.startsWith('officex:')) return;

    if (data.type === 'officex:set-content' && typeof data.content === 'string') {
      handlers.onSetContent(data.content, data.title);
    } else if (data.type === 'officex:get-content') {
      const snap = handlers.getSnapshot();
      postToHost({ type: 'officex:content', requestId: data.requestId, ...snap });
    } else if (data.type === 'officex:open-secvault') {
      handlers.onOpenSecVault();
    }
  };

  window.addEventListener('message', onMessage);
  postToHost({ type: 'officex:ready', version: '2.0.0' });

  return () => {
    window.removeEventListener('message', onMessage);
  };
}
