// Network Map Card
// The home network as a live map: internet throughput, gateway, switches and
// access points with health bars, SSID client counts and phones on Wi-Fi.
const NMC_VERSION = "1.0.0";
console.info(`%c NETWORK-MAP-CARD %c v${NMC_VERSION} `, "color:#fff;background:#3d7fd9;font-weight:bold", "color:#3d7fd9;background:#fff;font-weight:bold");

const NMC = { ok: "#2e9d5b", warn: "#f0a400", bad: "#e5533d", blue: "#3d7fd9", grey: "#9aa2ab" };
const NMC_ICON = {
  globe: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m6.9 6h-2.9a15.7 15.7 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8M12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.4 1.1-2.8 1.9-4M4.3 14a8 8 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4H4.3m.8 2h2.9c.3 1.3.8 2.5 1.4 3.6A8 8 0 0 1 5.1 16M8 8H5.1a8 8 0 0 1 4.3-3.6C8.8 5.5 8.3 6.7 8 8m4 12c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.4-1.1 2.8-1.9 4m2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4m.3 5.6c.6-1.1 1.1-2.3 1.4-3.6h2.9a8 8 0 0 1-4.3 3.6m1.8-5.6a16.5 16.5 0 0 0 0-4h3.4a8 8 0 0 1 0 4h-3.4z",
  gateway: "M3 7h18v6H3zm2 2v2h2V9zm4 0v2h2V9zm-4 6h14v2h-6v2h3v2H8v-2h3v-2H5z",
  switch: "M4 4h16v6H4zm2 2v2h2V6zm4 0v2h2V6zm4 0v2h2V6zM4 14h16v6H4zm2 2v2h2v-2zm4 0v2h2v-2z",
  ap: "M12 11a2 2 0 1 1 0 4 2 2 0 0 1 0-4M7.8 8.8l1.4 1.4a4 4 0 0 0 0 5.6l-1.4 1.4a6 6 0 0 1 0-8.4m8.4 0a6 6 0 0 1 0 8.4l-1.4-1.4a4 4 0 0 0 0-5.6zM5 6l1.4 1.4a8 8 0 0 0 0 11.2L5 20a10 10 0 0 1 0-14m14 0a10 10 0 0 1 0 14l-1.4-1.4a8 8 0 0 0 0-11.2z",
};

class NetworkMapCard extends HTMLElement {
  static getConfigElement() { return document.createElement("network-map-card-editor"); }
  static getStubConfig() { return { type: "custom:network-map-card", title: "Network", wan: {}, devices: [] }; }

  setConfig(config) {
    if (!config.devices && !config.wan) throw new Error("network-map-card: add wan and/or devices");
    const norm = JSON.stringify({ ...config, type: undefined });
    if (norm === this._norm) return;
    this._norm = norm;
    this._config = { hours: 24, ...config };
    this._built = false;
    this._lastKey = null;
    this._hist = null;
    this._fetchedAt = 0;
    if (this._hass) this.hass = this._hass;
  }
  getCardSize() { return 9; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  connectedCallback() {
    if (!this._ro) this._ro = new ResizeObserver(() => this._drawLinks());
    if (this._root) this._ro.observe(this._root.querySelector(".topo"));
  }
  disconnectedCallback() { if (this._ro) this._ro.disconnect(); }

  _st(id) { return id ? this._hass.states[id] : undefined; }
  _num(id) { const s = this._st(id); if (!s) return null; const v = parseFloat(s.state); return isNaN(v) ? null : v; }
  _devices() { return (this._config.devices || []).filter(d => d && d.name); }
  _mbps(id) {
    const s = this._st(id), v = this._num(id);
    if (v === null) return null;
    const u = String(s.attributes.unit_of_measurement || "").toLowerCase();
    const f = { "kib/s": 8 * 1024 / 1e6, "mib/s": 8 * 1048576 / 1e6, "gib/s": 8 * 1073741824 / 1e6, "kb/s": 0.008, "mb/s": 8, "gb/s": 8000,
      "b/s": 8 / 1e6, "bit/s": 1e-6, "kbit/s": 1e-3, "mbit/s": 1, "mbps": 1, "gbit/s": 1000 }[u];
    return f === undefined ? v : v * f;
  }
  _up(id) {
    const s = this._st(id);
    if (!s || !s.state || isNaN(Date.parse(s.state))) return "";
    const mins = Math.max(0, (Date.now() - new Date(s.state).getTime()) / 60000);
    return mins < 60 ? `up ${Math.round(mins)} min` : mins < 1440 ? `up ${Math.round(mins / 60)} h` : `up ${Math.floor(mins / 1440)} d`;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (!this._built) { this._build(); this._built = true; }
    const w = this._config.wan || {}, ids = [w.status, w.ip, w.download, w.upload];
    this._devices().forEach(d => ids.push(d.state, d.cpu, d.memory, d.firmware, d.uptime));
    (this._config.ssids || []).forEach(s => ids.push(s.entity));
    (this._config.people || []).forEach(p => ids.push(p.tracker, p.person));
    const key = JSON.stringify(ids.map(id => { const s = this._st(id); return s ? s.state : null; }));
    if (key !== this._lastKey) { this._lastKey = key; this._render(); }
    if ((this._config.ssids || []).length && Date.now() - this._fetchedAt > 10 * 60 * 1000) this._fetch();
  }

  async _fetch() {
    this._fetchedAt = Date.now();
    const ids = (this._config.ssids || []).map(s => s.entity).filter(Boolean);
    try {
      const r = await this._hass.callWS({ type: "recorder/statistics_during_period", start_time: new Date(Date.now() - (this._config.hours || 24) * 3600000).toISOString(),
        statistic_ids: ids, period: "hour", types: ["mean"] });
      this._hist = {};
      ids.forEach(id => { this._hist[id] = (r[id] || []).filter(p => typeof p.mean === "number").map(p => p.mean); });
    } catch (e) { this._hist = {}; }
    this._renderSsids();
  }

  _more(id) {
    if (!id) return;
    const ev = new Event("hass-more-info", { bubbles: true, composed: true });
    ev.detail = { entityId: id };
    this.dispatchEvent(ev);
  }

  // depth-ordered rows from parent links; devices without a known parent hang off the internet
  _levels() {
    const devs = this._devices(), byName = new Map(devs.map(d => [d.name, d])), depth = new Map();
    const dep = (d, seen = new Set()) => {
      if (depth.has(d.name)) return depth.get(d.name);
      if (!d.parent || !byName.has(d.parent) || seen.has(d.name)) { depth.set(d.name, 0); return 0; }
      seen.add(d.name);
      const v = dep(byName.get(d.parent), seen) + 1;
      depth.set(d.name, v);
      return v;
    };
    devs.forEach(d => dep(d));
    const rows = [];
    devs.forEach(d => { const k = depth.get(d.name); (rows[k] = rows[k] || []).push(d); });
    return rows.filter(Boolean);
  }

  _build() {
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      :host{display:block}
      ha-card{display:block;container-type:inline-size;padding:14px 16px 16px;color:var(--primary-text-color,#212121)}
      .head{display:flex;justify-content:space-between;align-items:center;gap:8px}
      .t{font-size:16px}
      .pill{font-size:11px;padding:3px 9px;border-radius:999px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pill.ok{background:rgba(46,157,91,.12);color:#1f7a45}.pill.warn{background:rgba(240,164,0,.15);color:#8a5a00}.pill.bad{background:rgba(229,83,61,.12);color:#b8392a}
      .topo{position:relative;margin-top:8px}
      svg.links{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
      .row{display:flex;justify-content:center;gap:10px;position:relative}
      .row+.row,.inet+.row{margin-top:28px}
      button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .n{background:rgba(127,127,127,.06);border-radius:14px;padding:8px 10px;min-width:0;width:220px;max-width:100%;display:grid;grid-template-columns:30px minmax(0,1fr);gap:8px;align-items:center;position:relative;z-index:1}
      .n.off{background:rgba(229,83,61,.08)}
      .n.small{width:auto;flex:1;max-width:150px;grid-template-columns:1fr;text-align:center;padding:8px 6px}
      .n.small .ic{margin:0 auto}
      .ic{width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center}
      .ic svg{width:18px;height:18px}
      .nm{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .sub{font-size:11px;color:var(--secondary-text-color,#727272);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .bars{display:flex;gap:6px;margin-top:4px}
      .bar{flex:1;height:4px;border-radius:2px;background:rgba(127,127,127,.15);overflow:hidden}
      .bar b{display:block;height:100%;border-radius:2px;transition:width .6s}
      .inet{display:flex;justify-content:center;align-items:center;gap:14px;position:relative;z-index:1}
      .globe{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center}
      .globe svg{width:24px;height:24px}
      .sp{font-size:12px;color:var(--secondary-text-color,#727272);white-space:nowrap;min-width:90px}
      .sp b{font-size:17px;color:var(--primary-text-color,#212121);font-weight:400}
      .wifi{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:16px}
      .ss{background:rgba(127,127,127,.06);border-radius:14px;padding:9px 11px;min-width:0}
      .ss .k{font-size:12px;color:var(--secondary-text-color,#727272);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ss .v{font-size:22px;margin-top:2px}.ss .v small{font-size:11.5px;color:var(--secondary-text-color,#727272);margin-left:4px}
      .ss svg{width:100%;height:20px;display:block;margin-top:4px}
      .ppl{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid var(--divider-color,#eef0f2)}
      .ppl .k{font-size:12px;color:var(--secondary-text-color,#727272)}
      .av{display:flex;gap:8px}
      .a{position:relative;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:500;color:#fff;background:#8b939d;background-size:cover;background-position:center}
      .a i{position:absolute;right:-1px;bottom:-1px;width:10px;height:10px;border-radius:50%;border:2px solid var(--card-background-color,#fff)}
      .a.off{opacity:.45;filter:grayscale(1)}
      [hidden]{display:none!important}
      @container (max-width:420px){.row.multi{gap:6px}.row.multi .bars{display:none}.row.multi .nm{font-size:12px}.sp{min-width:0}}
    </style>
    <ha-card>
      <div class="head"><span class="t" id="title"></span><span class="pill" id="pill"></span></div>
      <div class="topo" id="topo"><svg class="links" id="links"></svg></div>
      <div class="wifi" id="wifi"></div>
      <div class="ppl" id="ppl"><span class="k" id="pk"></span><span class="av" id="av"></span></div>
    </ha-card>`;
    this._root = root;
    const $ = (id) => root.getElementById(id);
    this._$ = $;
    $("title").textContent = this._config.title || "Network";
    const topo = $("topo");
    const w = this._config.wan || {};
    if (w.download || w.upload || w.status) {
      const inet = document.createElement("div");
      inet.className = "inet";
      inet.innerHTML = `<div class="sp" style="text-align:right" id="dn"></div><button class="globe" id="globe"><svg viewBox="0 0 24 24"><path fill="currentColor" d="${NMC_ICON.globe}"/></svg></button><div class="sp" id="upl"></div>`;
      topo.appendChild(inet);
      inet.querySelector("#globe").addEventListener("click", () => this._more(w.status || w.download));
    }
    this._nodeEls = new Map();
    this._levels().forEach((row, i) => {
      const r = document.createElement("div");
      r.className = `row${row.length > 1 ? " multi" : ""}`;
      row.forEach(d => {
        const b = document.createElement("button");
        b.className = `n${row.length > 1 ? " small" : ""}`;
        b.innerHTML = `<span class="ic"><svg viewBox="0 0 24 24"><path fill="currentColor" d="${NMC_ICON[d.kind] || NMC_ICON.switch}"/></svg></span><div style="min-width:0"><div class="nm"></div><div class="sub"></div><div class="bars"><span class="bar"><b class="cpu"></b></span><span class="bar"><b class="ram"></b></span></div></div>`;
        b.querySelector(".nm").textContent = d.name;
        b.addEventListener("click", () => this._more(d.state || d.cpu));
        r.appendChild(b);
        this._nodeEls.set(d.name, b);
      });
      topo.appendChild(r);
    });
    (this._config.ssids || []).forEach(s => {
      const el = document.createElement("button");
      el.className = "ss";
      el.innerHTML = `<div class="k"></div><div class="v"></div><svg viewBox="0 0 100 20" preserveAspectRatio="none"></svg>`;
      el.querySelector(".k").textContent = s.name || s.entity;
      el.addEventListener("click", () => this._more(s.entity));
      $("wifi").appendChild(el);
    });
    $("wifi").hidden = !(this._config.ssids || []).length;
    $("ppl").hidden = !(this._config.people || []).length;
    if (this._ro) this._ro.observe(topo); else { this._ro = new ResizeObserver(() => this._drawLinks()); this._ro.observe(topo); }
  }

  _render() {
    if (!this._root) return;
    const $ = this._$, w = this._config.wan || {};
    const wanUp = !w.status || ["on", "connected", "online", "home"].includes((this._st(w.status) || {}).state);
    const dn = this._mbps(w.download), up = this._mbps(w.upload);
    const fmt = (v) => (v === null ? "—" : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
    if ($("dn")) {
      $("dn").innerHTML = `<span style="color:${NMC.warn}">↓</span> <b>${fmt(dn)}</b> Mbps`;
      $("upl").innerHTML = `<span style="color:${NMC.blue}">↑</span> <b>${fmt(up)}</b> Mbps`;
      const g = $("globe");
      g.style.background = wanUp ? "rgba(61,127,217,.12)" : "rgba(229,83,61,.12)";
      g.style.color = wanUp ? NMC.blue : NMC.bad;
    }
    this._wanUp = wanUp;
    this._wanMbps = (dn || 0) + (up || 0);
    let down = [], updates = 0;
    this._devices().forEach(d => {
      const el = this._nodeEls.get(d.name);
      const s = this._st(d.state);
      const ok = !d.state || (s && ["connected", "online", "on", "home"].includes(String(s.state).toLowerCase()));
      if (!ok) down.push(d.name);
      if (d.firmware && (this._st(d.firmware) || {}).state === "on") updates++;
      const col = ok ? NMC.ok : NMC.bad;
      el.classList.toggle("off", !ok);
      const ic = el.querySelector(".ic");
      ic.style.background = ok ? "rgba(46,157,91,.14)" : "rgba(229,83,61,.14)";
      ic.style.color = col;
      const sub = [];
      if (!ok) sub.push(s ? String(s.state).replace(/^\w/, c => c.toUpperCase()) : "Unavailable");
      else {
        if (d.label) sub.push(d.label);
        if (d.show_ip !== false && d.kind === "gateway" && w.ip && this._st(w.ip)) sub.push(this._st(w.ip).state);
        else if (d.uptime) sub.push(this._up(d.uptime));
      }
      if (d.firmware && (this._st(d.firmware) || {}).state === "on") sub.push("update");
      el.querySelector(".sub").textContent = sub.filter(Boolean).join(" · ") || " ";
      const cpu = this._num(d.cpu), ram = this._num(d.memory);
      const cb = el.querySelector(".cpu"), rb = el.querySelector(".ram");
      cb.style.width = `${Math.min(100, cpu || 0)}%`; cb.style.background = cpu > 80 ? NMC.bad : NMC.ok;
      rb.style.width = `${Math.min(100, ram || 0)}%`; rb.style.background = ram > 90 ? NMC.bad : ram > 75 ? NMC.warn : NMC.blue;
      el.querySelector(".bars").hidden = cpu === null && ram === null;
      el.title = `${d.name}${cpu !== null ? ` · CPU ${Math.round(cpu)}%` : ""}${ram !== null ? ` · RAM ${Math.round(ram)}%` : ""}`;
      el._ok = ok;
    });
    const pill = $("pill");
    if (!wanUp) { pill.className = "pill bad"; pill.textContent = "Internet down"; }
    else if (down.length) { pill.className = "pill bad"; pill.textContent = `${down.join(", ")} offline`; }
    else if (updates) { pill.className = "pill warn"; pill.textContent = `All online · ${updates} update${updates > 1 ? "s" : ""} available`; }
    else { pill.className = "pill ok"; pill.textContent = "All devices online · firmware current"; }

    // people
    const ppl = this._config.people || [];
    let home = 0;
    $("av").innerHTML = "";
    ppl.forEach(p => {
      const tr = this._st(p.tracker), per = this._st(p.person);
      const on = !!tr && ["home", "on", "connected"].includes(tr.state);
      if (on) home++;
      const a = document.createElement("button");
      a.className = `a${on ? "" : " off"}`;
      const pic = per && per.attributes.entity_picture;
      if (pic) a.style.backgroundImage = `url("${pic}")`;
      else a.textContent = (p.name || "?").slice(0, 1);
      a.innerHTML += `<i style="background:${on ? NMC.ok : NMC.grey}"></i>`;
      a.title = `${p.name || ""}: ${on ? "on Wi-Fi" : "off Wi-Fi"}`;
      a.addEventListener("click", () => this._more(p.tracker));
      $("av").appendChild(a);
    });
    $("pk").textContent = `Phones on Wi-Fi · ${home} of ${ppl.length} home`;
    this._renderSsids();
    this._drawLinks();
  }

  _renderSsids() {
    if (!this._root) return;
    const cols = [NMC.warn, NMC.blue, NMC.ok, "#8e44ad"];
    [...this._$("wifi").children].forEach((el, i) => {
      const s = (this._config.ssids || [])[i], v = this._num(s.entity), c = cols[i % cols.length];
      el.querySelector(".v").innerHTML = `${v === null ? "—" : Math.round(v)}<small>clients</small>`;
      const h = [...((this._hist && this._hist[s.entity]) || [])];
      if (v !== null) h.push(v);
      if (h.length > 1) {
        const mn = Math.min(...h), mx = Math.max(...h), r = mx - mn || 1;
        const pts = h.map((x, k) => `${(k / (h.length - 1) * 100).toFixed(1)},${(18 - (x - mn) / r * 14).toFixed(1)}`).join(" ");
        el.querySelector("svg").innerHTML = `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`;
      }
    });
  }

  _drawLinks() {
    if (!this._root) return;
    const topo = this._$("topo"), svg = this._$("links"), R = topo.getBoundingClientRect();
    if (!R.width) return;
    const pt = (el, edge) => { const b = el.getBoundingClientRect(); return [b.left - R.left + b.width / 2, edge === "top" ? b.top - R.top : b.bottom - R.top]; };
    const links = [];
    const globe = this._$("globe");
    const devs = this._devices();
    const names = new Set(devs.map(d => d.name));
    devs.forEach(d => {
      const el = this._nodeEls.get(d.name);
      const parentEl = d.parent && names.has(d.parent) ? this._nodeEls.get(d.parent) : globe;
      if (!parentEl) return;
      const wan = parentEl === globe;
      const ok = el._ok !== false && (wan ? this._wanUp !== false : true);
      links.push({ a: parentEl, b: el, col: wan ? NMC.warn : (ok ? NMC.ok : NMC.bad), wan, ok });
    });
    const busy = Math.min(1, (this._wanMbps || 0) / (this._config.wan_max_mbps || 100));
    let s = "";
    links.forEach(({ a, b, col, wan, ok }) => {
      const [x1, y1] = pt(a, "bottom"), [x2, y2] = pt(b, "top"), my = (y1 + y2) / 2;
      const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${x1.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      s += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${ok ? .35 : .6}" stroke-width="2" ${ok ? "" : 'stroke-dasharray="4 3"'}/>`;
      if (!ok) return;
      const dur = wan ? (2.4 - 1.6 * busy) : 2.4, n = wan ? 3 : 2;
      for (let k = 0; k < n; k++) s += `<circle r="2.6" fill="${col}" opacity="0"><animate attributeName="opacity" values="0;1" dur="0.01s" begin="${(k * dur / n).toFixed(2)}s" fill="freeze"/><animateMotion dur="${dur.toFixed(2)}s" begin="${(k * dur / n).toFixed(2)}s" repeatCount="indefinite" path="${d}"/></circle>`;
    });
    svg.innerHTML = s;
  }
}

class NetworkMapCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...config }; this._render(); }
  set hass(hass) { this._hass = hass; if (this._f) this._f.hass = hass; }
  _render() {
    if (!this._f) {
      this._f = document.createElement("ha-form");
      this._f.computeLabel = (s) => ({ title: "Title", hours: "SSID history (hours)", wan_max_mbps: "Internet speed for fastest flow (Mbps)" }[s.name] || s.name);
      this._f.addEventListener("value-changed", (e) => {
        const out = { ...this._config, ...e.detail.value, type: this._config.type || "custom:network-map-card" };
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: out }, bubbles: true, composed: true }));
      });
      const note = document.createElement("p");
      note.style.cssText = "font-size:13px;color:var(--secondary-text-color)";
      note.textContent = "Devices, Wi-Fi networks and phones are set in the code editor (see the README for the layout).";
      this.appendChild(this._f);
      this.appendChild(note);
    }
    this._f.hass = this._hass;
    this._f.schema = [{ name: "title", selector: { text: {} } }, { name: "", type: "grid", schema: [
      { name: "hours", selector: { number: { mode: "box", min: 1, max: 168 } } },
      { name: "wan_max_mbps", selector: { number: { mode: "box", min: 1, max: 10000 } } }] }];
    this._f.data = { hours: 24, wan_max_mbps: 100, ...this._config };
  }
}

if (!customElements.get("network-map-card")) customElements.define("network-map-card", NetworkMapCard);
if (!customElements.get("network-map-card-editor")) customElements.define("network-map-card-editor", NetworkMapCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.find(c => c.type === "network-map-card")) {
  window.customCards.push({
    type: "network-map-card",
    name: "Network Map Card",
    description: "Your network as a live map: internet throughput, gateway, switches and APs with health, SSID clients and phones on Wi-Fi.",
    preview: true,
    documentationURL: "https://github.com/mycrouch/network-map-card",
  });
}
