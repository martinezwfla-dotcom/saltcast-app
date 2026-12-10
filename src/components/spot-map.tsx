import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import type { Spot } from '@/data/spots';
import { compass, height, windSpeed, type Units } from '@/lib/format';
import type { NowRating } from '@/lib/spot-ratings';
import { VerdictLabel } from '@/lib/verdict';

const C = Colors.dark;
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';

/** Pin colors, the same green / yellow / red as the ratings everywhere else in the app. */
export const PinColor = { go: C.go, maybe: C.maybe, nogo: C.noGo, none: '#8A9AA0' } as const;

/** One pin: a spot, its color and the words in its popup. */
export type SpotPin = { id: string; name: string; lat: number; lon: number; color: string; rating: string; line: string; sel: boolean; fav: boolean };

/** Leaflet + OpenStreetMap page, like the spot map on the website. Pins are sent in with setPins(). */
function spotMapHtml() {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${LEAFLET}leaflet.min.css">
<style>html,body,#m{margin:0;height:100%;background:#1b2d33}
.leaflet-popup-content{font:14px/1.4 -apple-system,system-ui,sans-serif;margin:10px 12px;min-width:170px}
.r{display:inline-flex;align-items:center;gap:6px;font-weight:700;margin:2px 0}.r i{width:10px;height:10px;border-radius:50%;display:inline-block}
.k{color:#557079;font-size:13px}
.go{display:block;margin-top:8px;width:100%;border:0;border-radius:999px;background:#0E7C86;color:#fff;font:600 14px -apple-system,system-ui,sans-serif;padding:8px 12px}
.lbl{background:rgba(14,42,51,.85);color:#fff;border:0;box-shadow:none;font:600 11px -apple-system,system-ui,sans-serif;padding:2px 6px;border-radius:6px}
.lbl:before{display:none}</style></head><body><div id="m"></div>
<script src="${LEAFLET}leaflet.min.js"></script><script>
var post=function(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});};
var map=L.map("m",{zoomControl:true,attributionControl:true,zoomSnap:.25}).setView([27.6,-83.2],6);
map.attributionControl.setPrefix(false);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:14,attribution:"&copy; OpenStreetMap"}).addTo(map);
var layer=L.layerGroup().addTo(map),fitted=false,moved=false,allPts=[];
// Frame all the pins. The WebView can first lay out at the wrong size (tab not shown yet), which left the map
// centered off Florida, so re-measure first and frame again whenever the size changes, until the user moves it.
function fit(){if(!allPts.length)return;map.invalidateSize(false);map.fitBounds(allPts,{padding:[20,20],maxZoom:9,animate:false});}
window.refit=function(){if(!moved)fit();};
map.on("dragstart",function(){moved=true;});
map.on("resize",function(){if(!moved)fit();});
window.addEventListener("resize",function(){setTimeout(window.refit,50);});
// Names show once zoomed in far enough that they don't pile up.
function labels(){var on=map.getZoom()>=8;layer.eachLayer(function(m){var t=m.getTooltip&&m.getTooltip();if(t){if(on)m.openTooltip();else m.closeTooltip();}});}
map.on("zoomend",labels);
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-go]");if(b)post({goto:b.getAttribute("data-go")});});
window.setPins=function(list){
 layer.clearLayers();var pts=[];
 list.forEach(function(p){
  // One tap opens the spot (user 2026-12-10: the popup + "Open this spot" button took several taps).
  // A bigger invisible ring under each dot makes it easy to hit with a finger.
  var open=function(){post({goto:p.id});};
  L.circleMarker([p.lat,p.lon],{radius:22,stroke:false,fillOpacity:0,fillColor:"#000"}).on("click",open).addTo(layer);
  var m=L.circleMarker([p.lat,p.lon],{radius:p.sel?12:9,color:p.sel?"#0E2A33":"#fff",weight:p.sel?3:2,fillColor:p.color,fillOpacity:.95});
  m.on("click",open);
  m.bindTooltip(esc(p.name),{permanent:true,direction:"right",offset:[8,0],className:"lbl"});
  m.addTo(layer);if(p.sel)m.bringToFront();pts.push([p.lat,p.lon]);});
 // Dots always sit above every tap ring, so a tap on a dot opens that dot.
 layer.eachLayer(function(l){if(l.options.radius!==22)l.bringToFront();});
 layer.eachLayer(function(l){if(l.options.weight===3)l.bringToFront();});
 allPts=pts;
 if(!fitted&&pts.length){fitted=true;fit();setTimeout(window.refit,300);}
 labels();
};
post({ready:true});
</script></body></html>`;
}

/** One Leaflet map in a WebView. Tapping a pin calls onOpen. */
function MapWeb({ pins, onOpen, style }: { pins: string; onOpen: (id: string) => void; style?: object }) {
  const ref = useRef<ComponentRef<typeof WebView>>(null);
  const [ready, setReady] = useState(false);
  const [page] = useState(spotMapHtml);

  useEffect(() => {
    if (ready) ref.current?.injectJavaScript(`window.setPins(${pins});true;`);
  }, [ready, pins]);

  // Opening the tab again frames all the spots (unless the map was dragged).
  useFocusEffect(
    useCallback(() => {
      if (ready) ref.current?.injectJavaScript('window.refit&&setTimeout(window.refit,100);true;');
    }, [ready]),
  );

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { ready?: boolean; goto?: string };
      if (m.ready) setReady(true);
      if (m.goto) onOpen(m.goto);
    } catch {}
  };

  return (
    <View style={style}>
      <WebView
        ref={ref}
        source={{ html: page, baseUrl: 'https://saltcastflorida.com/' }}
        originWhitelist={['*']}
        onMessage={onMessage}
        scrollEnabled={false}
        bounces={false}
        // Links never open inside the map.
        onShouldStartLoadWithRequest={(r: { url: string }) => r.url === 'about:blank' || r.url.startsWith('https://saltcastflorida.com/')}
        style={styles.web}
      />
      {!ready ? (
        <View style={styles.wait} pointerEvents="none">
          <ActivityIndicator color={C.accent} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Map of the spots, each pin colored by its rating right now for the chosen activity (like the website's spot map).
 * The expand button opens it full screen.
 */
export function SpotMap({
  spots,
  ratings,
  selectedId,
  favorites,
  units,
  busy,
  onOpen,
}: {
  spots: Spot[];
  ratings: Record<string, NowRating>;
  selectedId: string;
  favorites: string[];
  units: Units;
  busy: boolean;
  onOpen: (id: string) => void;
}) {
  const [full, setFull] = useState(false);
  // Measured here, outside the Modal: inside it the safe area reads as zero on iPhone (same fix as the Weather tab).
  const insets = useSafeAreaInsets();

  const pins = JSON.stringify(
    spots.map((s): SpotPin => {
      const r = ratings[s.id];
      return {
        id: s.id,
        name: s.name,
        lat: s.lat,
        lon: s.lon,
        sel: s.id === selectedId,
        fav: favorites.includes(s.id),
        color: r ? PinColor[r.verdict] : PinColor.none,
        rating: r ? `${VerdictLabel[r.verdict]} right now` : busy ? 'Loading…' : 'No rating yet',
        line: r
          ? `Wind ${compass(r.windDir)} ${windSpeed(r.wind, units)}${r.gusts != null ? ` (gusts ${windSpeed(r.gusts, units)})` : ''} · Seas ${height(r.waves, units)}`
          : '',
      };
    }),
  );
  const open = (id: string) => {
    setFull(false);
    onOpen(id);
  };

  return (
    <>
      <View style={styles.box}>
        <MapWeb pins={pins} onOpen={open} style={{ flex: 1 }} />
        <Pressable onPress={() => setFull(true)} style={styles.expand} hitSlop={8} accessibilityRole="button" accessibilityLabel="Full screen map">
          <Icon name="arrow.up.left.and.arrow.down.right" size={16} color={C.background} />
        </Pressable>
        {busy ? (
          <View style={styles.badge} pointerEvents="none">
            <ActivityIndicator size="small" color="#fff" />
            <ThemedText type="small" style={{ color: '#fff', fontWeight: 600 }}>
              Checking conditions…
            </ThemedText>
          </View>
        ) : null}
      </View>
      <Modal visible={full} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setFull(false)}>
        <View style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
          {full ? <MapWeb pins={pins} onOpen={open} style={{ flex: 1 }} /> : null}
          <Pressable
            onPress={() => setFull(false)}
            style={[styles.expand, { top: insets.top + Spacing.two }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close full screen map">
            <Icon name="arrow.down.right.and.arrow.up.left" size={16} color={C.background} />
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  box: { height: 400, borderRadius: 12, overflow: 'hidden', backgroundColor: C.backgroundElement },
  web: { flex: 1, backgroundColor: 'transparent' },
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  full: { flex: 1, backgroundColor: C.background },
  expand: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  badge: {
    position: 'absolute',
    bottom: Spacing.two,
    left: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(14,42,51,.88)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
});
