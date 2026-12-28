// Live sharing over Firebase's REST and streaming API. Every edit is a small path update
// ("items/eggs/on": true), so two people editing different things never overwrite each other.
export function setPath(tree, path, value) {
  const keys = path.split('/').filter(Boolean), last = keys.pop();
  if (last === undefined) return value ?? {};
  let t = tree;
  for (const k of keys) t = t[k] = t[k] && typeof t[k] === 'object' ? t[k] : {};
  if (value === null) delete t[last]; else t[last] = value;
  return tree;
}
export const applyAll = (tree, updates) => Object.entries(updates).reduce((t, [p, v]) => setPath(t, p, v), tree);
export function flatten(tree, prefix = '') {
  return Object.entries(tree).reduce((o, [k, v]) => v && typeof v === 'object' ? { ...o, ...flatten(v, `${prefix}${k}/`) } : { ...o, [prefix + k]: v }, {});
}
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

export class LiveList {
  // store: { get(), set(v) } for { code, pending }. onTree(tree) gets the shared list with unsent edits on top.
  constructor(db, store, onTree, onStatus) { Object.assign(this, { db, store, onTree, onStatus, remote: null, status: '' }); }
  get state() { return this.store.get() || {}; }
  get code() { return this.state.code; }
  url(code = this.code) { const u = new URL(this.db); u.pathname = `/lists/${code}.json`; return u; }
  say(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  async peek(code) { const r = await fetch(this.url(code)); if (!r.ok) throw new Error(r.status); return r.json(); }
  async create(tree) {
    const code = newCode(), r = await fetch(this.url(code), { method: 'PUT', body: JSON.stringify(tree) });
    if (!r.ok) throw new Error(r.status);
    this.join(code);
  }
  join(code) { this.store.set({ code, pending: {} }); this.remote = null; this.connect(); }
  leave() { this.store.set({}); this.remote = null; this.source?.close(); this.say(''); }
  push(updates) {
    if (!this.code) return;
    this.store.set({ code: this.code, pending: { ...this.state.pending, ...updates } });
    this.flush();
  }
  async flush() {
    const { code, pending = {} } = this.state;
    if (!code || this.busy || !Object.keys(pending).length) return;
    this.busy = true;
    let again = false;
    try {
      const r = await fetch(this.url(code), { method: 'PATCH', body: JSON.stringify(pending), signal: AbortSignal.timeout(15000) });
      if (!r.ok) { this.say('refused'); return; }
      if (this.code === code) {
        const left = { ...this.state.pending };
        for (const k in pending) if (left[k] === pending[k]) delete left[k];
        this.store.set({ code, pending: left });
        if (this.remote) applyAll(this.remote, pending);
      }
      again = Object.keys(this.state.pending || {}).length > 0;
    } catch { this.say('offline'); } finally { this.busy = false; }
    if (again) this.flush();
  }
  connect() {
    this.source?.close();
    if (!this.code) return;
    const s = this.source = new EventSource(this.url());
    const got = patch => e => {
      if (s !== this.source) return;
      const { path, data } = JSON.parse(e.data);
      if (path === '/' && data === null && !patch) return this.say('missing');
      if (path === '/' && !patch) this.remote = data;
      else if (!this.remote) return;
      else if (patch) for (const [k, v] of Object.entries(data)) setPath(this.remote, `${path}/${k}`, v);
      else setPath(this.remote, path, data);
      this.say('live');
      this.onTree(applyAll(structuredClone(this.remote), this.state.pending || {}));
    };
    s.addEventListener('put', got(false)); s.addEventListener('patch', got(true));
    for (const n of ['cancel', 'auth_revoked']) s.addEventListener(n, () => { s.close(); this.say('refused'); });
    s.onerror = () => s === this.source && this.say('offline');
    this.flush();
  }
}
