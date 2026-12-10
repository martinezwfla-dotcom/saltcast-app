import type { Spot } from '@/data/spots';
import { NewsCss, RadarCss, SiteCss } from '@/lib/web-panels';

/**
 * The Radar and News pages in the Radar tab run the website's own scripts (radar.js, news.js) inside a WebView
 * whose base address is saltcastflorida.com, so the app gets the same radar and news as the site:
 * - Radar: NOAA NEXRAD 1-hour loop, about 2 hours of HRRR future radar (purple), GOES lightning, NWS warning boxes.
 * - News: NWS/NHC alerts that open in place, Florida headlines that link to the outlet, Live from NOAA strip.
 * Styles come from the site (src/lib/web-panels.ts, made by scripts/web-panels.py).
 */
export const SiteBase = 'https://saltcastflorida.com/';

// The site's dark theme, with iPhone system fonts.
const Theme = `:root{--bg:#0E2A33;--surface:#11242B;--surface-2:#173039;--line:#244049;--ink:#E3EEF0;--muted:#8CA8B0;--accent:#4FC3CC;--accent-ink:#06232A;
--go:#4CC07F;--fair:#E6AE3A;--nogo:#EE6B55;--f-display:-apple-system-condensed,"SF Pro Display",system-ui,sans-serif;--f-body:-apple-system,system-ui,sans-serif;
--f-mono:ui-monospace,Menlo,monospace;color-scheme:dark}
*{box-sizing:border-box}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 var(--f-body);-webkit-tap-highlight-color:transparent}
h1,h2,h3{font-family:var(--f-display);font-weight:600;line-height:1.05;margin:0;letter-spacing:.01em}`;

function page(css: string, body: string) {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>${Theme}\n${SiteCss}\n${css}</style></head><body>${body}</body></html>`;
}

/**
 * Full screen maps: the map's expand button (the site's fullmap.js) calls window.SC_FULL, which asks the app to open
 * the map in its own full screen view. In that view the page starts with the map already expanded (SC_FS_START).
 */
export function fullScript(panelId: string, full: boolean) {
  return `window.SC_FULL=function(on){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({full:!!on}));};${
    full ? `window.SC_FS_START=${JSON.stringify(panelId)};` : ''
  }`;
}

/**
 * The expand button, styled like the Spots tab map's: a white square in the map's top right corner with diagonal
 * arrows (the site puts a round button in the panel header, which was easy to miss). In the full screen view the
 * same button, with arrows pointing in, closes it; it sits below the clock and notch because the app's full screen
 * view is padded by the safe area.
 */
const OnMapCss = `.rdr-head .fs-btn{display:none}
.rdr-stage .fs-btn.sc-map{position:absolute;top:10px;right:10px;z-index:5;width:36px;height:36px;border-radius:8px;border:0;background:#fff;color:#0E2A33;
box-shadow:0 1px 6px rgba(0,0,0,.3);display:inline-flex;align-items:center;justify-content:center;padding:0;margin:0}
.rdr-stage .fs-btn.sc-map svg{width:18px;height:18px;stroke-width:2.4}
.rdr-alert,.wnd-near{top:auto!important;right:auto!important;left:10px!important;bottom:44px!important}`;
const OnMapIcon =
  '<svg class="fs-out" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6"/></svg>' +
  '<svg class="fs-in" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5"/></svg>';
const OnMapScript = `(function(){var I=${JSON.stringify(OnMapIcon)};
function mv(){document.querySelectorAll(".rdr").forEach(function(p){var b=p.querySelector(".rdr-head [data-fullmap]"),st=p.querySelector(".rdr-stage");
if(b&&st){b.classList.add("sc-map");b.innerHTML=I;st.appendChild(b);}});}
new MutationObserver(mv).observe(document.documentElement,{childList:true,subtree:true});mv();})();`;

function spotJson(spot: Spot) {
  return JSON.stringify({ id: spot.id, name: spot.name, lat: spot.lat, lon: spot.lon }).replace(/</g, '\\u003c');
}

export function radarHtml(spot: Spot, full = false): string {
  const css = `${RadarCss}
#detail{padding:8px 12px 12px}.d-head{display:none}
.rdr{margin:0;padding:10px;border-radius:12px;box-shadow:none}
.rdr-x{display:none}
.rdr-map{height:calc(100vh - 330px)!important;min-height:280px}
.ltg-banner{margin:0 0 10px}
@media (max-width:600px){.rdr-map{height:calc(100vh - 330px)!important}}
${OnMapCss}`;
  const body = `<div id="detail"><div class="d-head"></div></div><button type="button" data-radar hidden></button>
<script>
var S=${spotJson(spot)};
${fullScript('radar', full)}
${OnMapScript}
window.SC_STATE=function(){return {spot:S,water:"near"};};
try{localStorage.setItem("fwf-radar","1");}catch(e){}
// Open the radar panel if radar.js didn't already (when this page has no saved storage).
setTimeout(function(){var p=document.getElementById("radar");if(!p||p.hidden){var b=document.querySelector("[data-radar]");if(b)b.click();}},1500);
</script>
<script src="/radar.js"></script>`;
  return page(css, body);
}

export function newsHtml(): string {
  const css = `${NewsCss}
.news{margin:0;border:0;border-radius:0;padding:12px 14px 24px;background:var(--bg)}
.news .fine{font-size:12px}`;
  // News starts on All Florida (the area chips still narrow it to one coast).
  const body = `<section class="news" id="news"><div class="news-tabs" role="tablist" aria-label="Area"></div><div class="news-live"></div><div class="news-body"></div></section>
<script src="/news.js"></script>`;
  return page(css, body);
}

/** One dot on the wind map: our spots plus the person's searched/saved places. */
export type WindSpot = { id: string; name: string; lat: number; lon: number; fav: boolean; sel: boolean };

/**
 * The website's live wind map (wind.js): measured wind arrows at NOAA buoys, coastal stations and airports,
 * moving wind-flow streaks, and the person's spots. Tapping a spot posts {goto: id} back to the app.
 */
export function windHtml(spot: Spot, spots: WindSpot[], full = false): string {
  const css = `${RadarCss}
#detail{padding:8px 12px 12px}.d-head{display:none}
.rdr{margin:0;padding:10px;border-radius:12px;box-shadow:none}
.rdr-x{display:none}
.wnd .rdr-map{height:calc(100vh - 300px)!important;min-height:300px}
${OnMapCss}`;
  const list = JSON.stringify(spots).replace(/</g, '\\u003c');
  const body = `<div id="detail"><div class="d-head"></div></div><button type="button" data-wind hidden></button>
<script>
var S=${spotJson(spot)},B=${list};
${fullScript('windmap', full)}
${OnMapScript}
window.SC_STATE=function(){return {spot:S,water:"near"};};
window.SC_BOARD=function(){return B.map(function(b){return {id:b.id,name:b.name,lat:b.lat,lon:b.lon,fav:b.fav,sel:b.sel,st:"na"};});};
window.SC_GOTO=function(id){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({goto:id}));};
try{localStorage.setItem("fwf-wind","1");}catch(e){}
setTimeout(function(){var p=document.getElementById("windmap");if(!p||p.hidden){var b=document.querySelector("[data-wind]");if(b)b.click();}},1200);
</script>
<script src="/wind.js"></script>`;
  return page(css, body);
}
