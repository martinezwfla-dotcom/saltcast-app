import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { icon, order, type Place } from '@/lib/nearby';

const C = Colors.dark;
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';

type Center = { lat: number; lon: number; name: string; area?: boolean };

/** Leaflet + OpenStreetMap page (same map as the website's Nearby panel). Pins are sent in with setPins(). */
export function nearbyMapHtml(c: Center) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${LEAFLET}leaflet.min.css">
<style>html,body,#m{margin:0;height:100%;background:#1b2d33}
.pin{background:none;border:0}.pin span{display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:#fff;border:2px solid #0B7A84;font-size:17px;line-height:1;box-shadow:0 1px 4px rgba(0,0,0,.35)}
.pin.ck span{border-color:#2E9E5B}
.leaflet-popup-content{font:14px/1.4 -apple-system,system-ui,sans-serif;margin:10px 12px}.k{color:#557079;font-size:12px}
#hint{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:800;background:rgba(14,42,51,.88);color:#fff;font:600 13px -apple-system,system-ui,sans-serif;padding:6px 12px;border-radius:999px;pointer-events:none;white-space:nowrap}
#hint[hidden]{display:none}</style></head><body><div id="m"></div><div id="hint" hidden></div>
<script src="${LEAFLET}leaflet.min.js"></script><script>
var post=function(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});};
var map=L.map("m",{zoomControl:true,attributionControl:true}).setView([${c.lat},${c.lon}],11);
map.attributionControl.setPrefix(false);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18,attribution:"&copy; OpenStreetMap"}).addTo(map);
var layer=L.layerGroup().addTo(map),user=false,fitted="",hint=document.getElementById("hint");
["touchstart","mousedown","wheel"].forEach(function(e){document.getElementById("m").addEventListener(e,function(){user=true;},{passive:true});});
map.on("moveend",function(){if(!user)return;user=false;var c=map.getCenter(),b=map.getBounds();
 post({moved:{lat:c.lat,lon:c.lng,zoom:map.getZoom(),span:(b.getNorth()-b.getSouth())*69}});});
window.setHint=function(t){hint.hidden=!t;hint.textContent=t||"";};
// c: center {lat,lon,name,area}; list: places; fit: refit the view when the place or list changes (never in a map area).
window.setPins=function(c,list){
 layer.clearLayers();
 if(!c.area)L.circleMarker([c.lat,c.lon],{radius:7,color:"#fff",weight:2,fillColor:"#0E7C86",fillOpacity:1}).bindTooltip(esc(c.name)).addTo(layer);
 var pts=[[c.lat,c.lon]];
 list.forEach(function(p){
  L.marker([p.lat,p.lon],{icon:L.divIcon({className:"pin"+(p.ck?" ck":""),html:"<span>"+p.g+"</span>",iconSize:[32,32],iconAnchor:[16,16],popupAnchor:[0,-14]}),zIndexOffset:p.ck?500:0})
   .bindPopup("<b>"+esc(p.name)+"</b><br><span class=k>"+esc(p.kind)+"</span><br>"+p.icons).addTo(layer);
  pts.push([p.lat,p.lon]);});
 var key=c.lat+","+c.lon+":"+list.length;
 if(!c.area&&key!==fitted){fitted=key;if(pts.length>1)map.fitBounds(pts.slice(0,13),{padding:[24,24],maxZoom:14});else map.setView([c.lat,c.lon],11);}
};
post({ready:true});
</script></body></html>`;
}

type MapProps = {
  center: Center;
  places: Place[];
  busy: boolean;
  onMove: (lat: number, lon: number) => void;
};

/**
 * Map above the Nearby list. Dragging or zooming it a few miles calls onMove with the new middle of the map,
 * so the list can load what's there (same as the website). The expand button (same as the Spots tab map)
 * opens it full screen; the same corner button there collapses it.
 */
export function NearbyMap(props: MapProps) {
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  // Measured here, outside the Modal: inside it the safe area reads as zero on iPhone (same fix as the Spots map).
  const insets = useSafeAreaInsets();

  if (failed)
    return (
      <ThemedText type="small" themeColor="textSecondary">
        The map couldn&apos;t load. The list below still works.
      </ThemedText>
    );
  return (
    <View style={styles.box}>
      <MapWeb {...props} onFail={() => setFailed(true)} style={styles.web} />
      <Pressable onPress={() => setFull(true)} style={styles.expand} hitSlop={8} accessibilityRole="button" accessibilityLabel="Full screen map">
        <Icon name="arrow.up.left.and.arrow.down.right" size={16} color={C.background} />
      </Pressable>
      <Modal visible={full} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setFull(false)}>
        <View style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
          {full ? <MapWeb {...props} onFail={() => setFull(false)} style={styles.web} /> : null}
          <Pressable
            onPress={() => setFull(false)}
            style={[styles.expand, { top: insets.top + Spacing.two, right: insets.right + Spacing.two }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close full screen map">
            <Icon name="arrow.down.right.and.arrow.up.left" size={16} color={C.background} />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

/** One live map page: the small one above the list, or the full screen one. */
function MapWeb({ center, places, busy, onMove, onFail, style }: MapProps & { onFail: () => void; style: StyleProp<ViewStyle> }) {
  const ref = useRef<ComponentRef<typeof WebView>>(null);
  const [ready, setReady] = useState(false);
  // The page is made once per spot: later changes are sent in, so the map keeps where the user moved it.
  const [page] = useState(() => nearbyMapHtml(center));

  const pins = JSON.stringify(
    places.map((p) => {
      const o = order(p.offers);
      return { name: p.name, kind: p.kind, lat: p.lat, lon: p.lon, ck: !!p.checked, g: p.kind === 'Marina' || !o.length ? '⚓' : icon(o[0]), icons: o.map(icon).join(' ') };
    }),
  );
  const c = JSON.stringify(center);
  useEffect(() => {
    if (!ready) return;
    ref.current?.injectJavaScript(`window.setPins(${c},${pins});window.setHint(${JSON.stringify(busy && center.area ? 'Finding places in this area…' : '')});true;`);
  }, [ready, c, pins, busy, center.area]);

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { ready?: boolean; moved?: { lat: number; lon: number; zoom: number; span: number } };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.ready) setReady(true);
    const v = m.moved;
    if (!v) return;
    if (v.zoom < 9) {
      ref.current?.injectJavaScript(`window.setHint("Zoom in to see places");true;`);
      return;
    }
    // Small moves keep the list; a few miles (or a quarter of the map) loads the new area.
    const dLat = (v.lat - center.lat) * 69,
      dLon = (v.lon - center.lon) * 69 * Math.cos((center.lat * Math.PI) / 180);
    if (Math.hypot(dLat, dLon) < Math.max(2, v.span / 4)) return;
    // Rounded to about a mile so nearby moves share one lookup.
    onMove(Math.round(v.lat * 50) / 50, Math.round(v.lon * 50) / 50);
  };

  return (
    <View style={style}>
      <WebView
        ref={ref}
        source={{ html: page, baseUrl: 'https://saltcastflorida.com/' }}
        originWhitelist={['*']}
        onMessage={onMessage}
        onError={onFail}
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

const styles = StyleSheet.create({
  box: { height: 280, borderRadius: 12, overflow: 'hidden', backgroundColor: C.backgroundElement },
  web: { flex: 1, backgroundColor: 'transparent' },
  full: { flex: 1, backgroundColor: C.background },
  // Same white corner button as the Spots tab map.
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
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
