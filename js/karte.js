// Landkarte: Ebenen, Schärfe, eigener Standort. Die Touren zeichnet app.js.
import { $, ruhig, merken } from './dom.js';
const L = window.L;

export const karte = L.map('karte', { zoomControl: false, attributionControl: false, minZoom: 6.5, maxZoom: 18, zoomSnap: .25, wheelPxPerZoomLevel: 100, maxBounds: [[46.6, -1], [52.9, 18]], maxBoundsViscosity: .7, zoomAnimation: !ruhig, fadeAnimation: !ruhig, markerZoomAnimation: !ruhig, bounceAtZoomLimits: false });
karte.setView([50.45, 7.2], 8);

const Kacheln = L.TileLayer.extend({
  _setView(mitte, zoom, ohnePutzen, ohneNeu) { // wie Leaflet, nur früher zur nächsten, schärferen Stufe
    const stufe = this._clampZoom(Math.floor(zoom + .75)), neu = this.options.updateWhenZooming && stufe !== this._tileZoom;
    if (!ohneNeu || neu) { this._tileZoom = stufe; this._abortLoading?.(); this._updateLevels(); this._resetGrid(); this._update(mitte); if (!ohnePutzen) this._pruneTiles(); this._noPrune = !!ohnePutzen; }
    this._setZoomTransforms(mitte, zoom);
  }
});
const ebene = (url, opt) => new Kacheln(url, { minNativeZoom: 6, maxNativeZoom: 17, maxZoom: 18, keepBuffer: 2, updateWhenZooming: false, noWrap: true, ...opt });
const jahr = new Date().getFullYear();
export const TOPO = 'https://sgx.geodatenzentrum.de/wmts_topplus_open/tile/1.0.0/web/default/WEBMERCATOR/{z}/{y}/{x}.png';
export const GRUND = {
  topo: { name: 'Topo', zusatz: 'amtliche Karte, gut lesbar', quelle: `© BKG (${jahr}), OpenStreetMap`, l: ebene(TOPO, { maxNativeZoom: 18 }) },
  alpin: { name: 'Alpin', zusatz: 'OpenTopoMap mit Höhenlinien und Pfaden', quelle: '© OpenTopoMap (CC-BY-SA), OpenStreetMap', l: ebene('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { subdomains: 'abc' }) }
};
export const DARUEBER = {
  wandern: { name: 'Markierte Wanderwege', l: ebene('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', { opacity: .75, zIndex: 5, maxNativeZoom: 18 }) },
  mtb: { name: 'Ausgeschilderte MTB-Strecken', l: ebene('https://tile.waymarkedtrails.org/mtb/{z}/{x}/{y}.png', { opacity: .75, zIndex: 6, maxNativeZoom: 18 }) }
};
export const ebenen = { grund: 'topo', dazu: [], ...merken.lies('ebenen') }; if (!GRUND[ebenen.grund]) ebenen.grund = 'topo';
export function zeigeEbenen() {
  for (const [k, e] of Object.entries(GRUND)) if (k === ebenen.grund) e.l.addTo(karte); else e.l.remove();
  for (const [k, e] of Object.entries(DARUEBER)) if (ebenen.dazu.includes(k)) e.l.addTo(karte); else e.l.remove();
  $('#quellen-knopf').textContent = GRUND[ebenen.grund].quelle + (ebenen.dazu.length ? ', Waymarked Trails' : ''); merken.schreib('ebenen', ebenen);
}

/* ---------- Standort: aus, folgen, nur zeigen ---------- */
const PUNKT = L.divIcon({ html: '<span class="ich"></span>', className: '', iconSize: [22, 22], iconAnchor: [11, 11] });
let wacht = null, marke = null, kreis = null; export const ich = { ll: null, genau: 0, folgen: false, an: false };
const meldung = { 1: 'Der Standort ist für diese App gesperrt. Einstellungen, Datenschutz, Ortungsdienste.', 2: 'Kein Standort gefunden. Unter freiem Himmel noch einmal versuchen.', 3: 'Kein Standort gefunden. Unter freiem Himmel noch einmal versuchen.' };
export function standort(beiOrt, beiFehler) { // ein Tippen auf den Knopf
  if (ich.an && ich.ll && !ich.folgen) { ich.folgen = true; karte.setView(ich.ll, Math.max(karte.getZoom(), 14.5)); beiOrt(); return; }
  if (ich.an) { ortAus(); beiOrt(); return; }
  if (!navigator.geolocation) { beiFehler('Dieses Gerät gibt keinen Standort weiter.'); return; }
  ich.an = ich.folgen = true; let erst = true;
  wacht = navigator.geolocation.watchPosition(p => {
    if (!ich.an) return; ich.ll = [p.coords.latitude, p.coords.longitude]; ich.genau = p.coords.accuracy;
    if (!marke) { kreis = L.circle(ich.ll, { radius: ich.genau, color: '#1a73e8', weight: 1, fillOpacity: .12, interactive: false }).addTo(karte); marke = L.marker(ich.ll, { icon: PUNKT, interactive: false, keyboard: false, zIndexOffset: 3000 }).addTo(karte); }
    marke.setLatLng(ich.ll); kreis.setLatLng(ich.ll).setRadius(ich.genau);
    if (ich.folgen) { if (erst) karte.setView(ich.ll, Math.max(karte.getZoom(), 14.5)); else karte.panTo(ich.ll); } erst = false; beiOrt();
  }, e => { if (!ich.ll || e.code === 1) { ortAus(); beiFehler(meldung[e.code] || meldung[2]); beiOrt(); } }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 25000 });
  beiOrt();
}
export function ortAus() { if (wacht != null) navigator.geolocation.clearWatch(wacht); wacht = null; marke?.remove(); kreis?.remove(); marke = kreis = null; ich.an = ich.folgen = false; ich.ll = null; }
karte.on('dragstart', () => { if (ich.folgen) { ich.folgen = false; karte.fire('losgelassen'); } });
