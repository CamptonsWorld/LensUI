// Talking to the Lens server (tools/lens-server) from the app: sign in with the Lens ID, keep the
// session, and call the forum and relay. No Tauri import here: the two things only the PC can do
// (hand over the ID card, sign a challenge) are passed in, so this runs in tests against the real
// server code. Reference: docs/LENS_SERVER.md.

export interface Signer {
  /** The person's ID card (identity_card). */
  card(): Promise<unknown>;
  /** A sign-in proof for this server and this challenge (the identity core's sign_challenge). */
  prove(audience: string, challenge: string): Promise<unknown>;
}

export class ServerError extends Error {
  constructor(public status: number, public code: string, message?: string) {
    super(message ?? code);
  }
}

export interface SessionStore {
  get(): { session: string; expires: number } | null;
  set(value: { session: string; expires: number } | null): void;
}

export const memoryStore = (): SessionStore => {
  let value: { session: string; expires: number } | null = null;
  return { get: () => value, set: (v) => (value = v) };
};

export interface ServerOptions {
  base: string;
  signer?: Signer;
  store?: SessionStore;
  fetch?: (request: Request) => Promise<Response>;
  now?: () => number;
}

/** One connection to the Lens server. Reading works signed out; the first write signs in. */
export class LensServer {
  private signingIn: Promise<string> | null = null;
  private store: SessionStore;
  constructor(private o: ServerOptions) {
    this.store = o.store ?? memoryStore();
  }

  get signedIn(): boolean {
    const s = this.store.get();
    return !!s && s.expires > (this.o.now?.() ?? Date.now()) + 60_000;
  }

  signOut(): void {
    this.store.set(null);
  }

  /** Signs in now (otherwise it happens on the first call that needs it). Returns the member. */
  async signIn(): Promise<unknown> {
    if (!this.o.signer) throw new ServerError(403, "no-lens-id", "Make a Lens ID first.");
    const c = await this.raw<{ audience: string; challenge: string }>("POST", "/auth/challenge");
    // The proof is tied to the address the server names; refuse one that isn't the server we called.
    if (new URL(c.audience).origin !== new URL(this.o.base).origin) throw new ServerError(403, "wrong-server", "That server isn't who it says it is.");
    const [card, proof] = [await this.o.signer.card(), await this.o.signer.prove(c.audience, c.challenge)];
    const r = await this.raw<{ session: string; expires: number; member: unknown }>("POST", "/auth/sign-in", { card, proof });
    this.store.set({ session: r.session, expires: r.expires });
    return r.member;
  }

  private async session(): Promise<string> {
    if (this.signedIn) return this.store.get()!.session;
    this.signingIn ??= this.signIn().then(() => this.store.get()!.session).finally(() => (this.signingIn = null));
    return this.signingIn;
  }

  private async raw<T>(method: string, path: string, body?: unknown, session?: string): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (session) headers.authorization = `Bearer ${session}`;
    const request = new Request(this.o.base.replace(/\/$/, "") + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    let res: Response;
    try {
      res = await (this.o.fetch ?? fetch)(request);
    } catch {
      throw new ServerError(0, "offline", "Can't reach the Lens server right now.");
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new ServerError(res.status, String(data.error ?? "server"), typeof data.message === "string" ? data.message : undefined);
    return data as T;
  }

  /** A call that works signed out (and sends the session when there is one). */
  async read<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const q = Object.entries(query).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");
    return this.raw<T>("GET", path + (q ? `?${q}` : ""), undefined, this.signedIn ? this.store.get()!.session : undefined);
  }

  /** A call that needs the person: signs in first if needed, and once more if the session was refused. */
  async write<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
    try {
      return await this.raw<T>(method, path, body, await this.session());
    } catch (err) {
      if (!(err instanceof ServerError) || err.code !== "sign-in") throw err;
      this.store.set(null);
      return this.raw<T>(method, path, body, await this.session());
    }
  }
}
