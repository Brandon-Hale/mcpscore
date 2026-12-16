import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

/**
 * Delegating transport that records the protocol version the client negotiates.
 * The SDK client does not expose this value publicly, but always reports it to the transport.
 */
export class RecordingTransport implements Transport {
  negotiatedProtocolVersion: string | null = null;

  constructor(private readonly inner: Transport) {}

  get onclose() { return this.inner.onclose; }
  set onclose(handler) { this.inner.onclose = handler; }
  get onerror() { return this.inner.onerror; }
  set onerror(handler) { this.inner.onerror = handler; }
  get onmessage() { return this.inner.onmessage; }
  set onmessage(handler) { this.inner.onmessage = handler; }
  get sessionId() { return this.inner.sessionId; }

  start() { return this.inner.start(); }
  send(...args: Parameters<Transport["send"]>) { return this.inner.send(...args); }
  close() { return this.inner.close(); }

  setProtocolVersion(version: string): void {
    this.negotiatedProtocolVersion = version;
    this.inner.setProtocolVersion?.(version);
  }
}
