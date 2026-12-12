import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed } from 'lucide-react';
import { getLocalizedName, STATUS_LABELS } from '../i18n/translations.ts';
import type { Locale, ReportListItemDTO } from '../shared/types.ts';

interface InteractiveMapProps {
  reports?: ReportListItemDTO[];
  locale: Locale;
  mode?: 'explorer' | 'picker';
  center?: [number, number];
  zoom?: number;
  selectedCoords?: { lat: number; lng: number } | null;
  onSelectCoords?: (lat: number, lng: number) => void;
  onSelectReport?: (report: ReportListItemDTO) => void;
  heightClass?: string;
}

interface ClusterBucket {
  lat: number;
  lng: number;
  items: ReportListItemDTO[];
}

function clusterReports(items: ReportListItemDTO[], zoomLevel: number): ClusterBucket[] {
  if (items.length === 0) return [];
  if (zoomLevel >= 14) {
    return items.map((item) => ({ lat: item.latitude, lng: item.longitude, items: [item] }));
  }

  // Spatial grid size scales cleanly by zoom level
  const gridDeg = Math.max(0.004, 1.8 / Math.pow(2, zoomLevel - 4));
  const buckets = new Map<string, ClusterBucket>();

  for (const item of items) {
    const gx = Math.floor(item.latitude / gridDeg);
    const gy = Math.floor(item.longitude / gridDeg);
    const key = `${gx}:${gy}`;
    const existing = buckets.get(key);
    if (existing) {
      const n = existing.items.length;
      existing.lat = (existing.lat * n + item.latitude) / (n + 1);
      existing.lng = (existing.lng * n + item.longitude) / (n + 1);
      existing.items.push(item);
    } else {
      buckets.set(key, {
        lat: item.latitude,
        lng: item.longitude,
        items: [item],
      });
    }
  }

  return Array.from(buckets.values());
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  reports = [],
  locale,
  mode = 'explorer',
  center = [41.311081, 69.240562],
  zoom = 11,
  selectedCoords = null,
  onSelectCoords,
  onSelectReport,
  heightClass = 'h-[460px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.CircleMarker | null>(null);
  const [currentZoom, setCurrentZoom] = useState(zoom);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    if (mode === 'picker') {
      map.on('click', (ev: L.LeafletMouseEvent) => {
        onSelectCoords?.(
          Number(ev.latlng.lat.toFixed(6)),
          Number(ev.latlng.lng.toFixed(6)),
        );
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recenter when explicit center changes (e.g. selecting a region/district)
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(center, zoom, { animate: true });
  }, [center, zoom]);

  // Render picker marker
  useEffect(() => {
    if (mode !== 'picker' || !mapRef.current) return;
    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.remove();
      pickerMarkerRef.current = null;
    }
    if (selectedCoords) {
      const marker = L.circleMarker([selectedCoords.lat, selectedCoords.lng], {
        radius: 10,
        color: '#065F46',
        weight: 3,
        fillColor: '#10B981',
        fillOpacity: 0.9,
      }).addTo(mapRef.current);
      pickerMarkerRef.current = marker;
    }
  }, [mode, selectedCoords]);

  // Render clustered report markers in explorer mode
  useEffect(() => {
    if (mode !== 'explorer' || !mapRef.current || !layerGroupRef.current) return;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    group.clearLayers();

    const clusters = clusterReports(reports, currentZoom);

    for (const cluster of clusters) {
      if (cluster.items.length > 1) {
        const icon = L.divIcon({
          className: 'tozamahalla-cluster-icon',
          html: `<div style="width:36px;height:36px;border-radius:9999px;background:#065F46;color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;box-shadow:0 4px 12px rgba(0,0,0,0.22);">${cluster.items.length}</div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        const marker = L.marker([cluster.lat, cluster.lng], { icon });
        marker.on('click', () => {
          const bounds = L.latLngBounds(cluster.items.map((r) => [r.latitude, r.longitude]));
          map.fitBounds(bounds.pad(0.25), { maxZoom: 16 });
        });
        group.addLayer(marker);
      } else {
        const report = cluster.items[0];
        if (!report) continue;
        const isResolved = report.status === 'resolved';
        const borderCol = isResolved ? '#059669' : '#111827';
        const fillCol = isResolved ? '#10B981' : report.category.colorHex || '#059669';

        const icon = L.divIcon({
          className: 'tozamahalla-pin-icon',
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:${escapeHtml(fillCol)};border:2.5px solid ${escapeHtml(borderCol)};box-shadow:0 2px 8px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;"><div style="width:7px;height:7px;border-radius:9999px;background:#fff;"></div></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const marker = L.marker([report.latitude, report.longitude], { icon });
        const statusText = STATUS_LABELS[locale][report.status] || report.status;
        const catText = getLocalizedName(report.category, locale);

        const popupEl = document.createElement('div');
        popupEl.className = 'min-w-[220px] space-y-1.5 text-xs';
        popupEl.innerHTML = `
          <div style="font-family:monospace;font-size:11px;opacity:0.7;">${escapeHtml(report.trackingNumber)} · ${escapeHtml(statusText)}</div>
          <div style="font-weight:700;font-size:13px;line-height:1.3;">${escapeHtml(report.title)}</div>
          <div style="opacity:0.8;">${escapeHtml(catText)}</div>
          <div style="opacity:0.75;">${escapeHtml(report.address)}</div>
        `;

        if (onSelectReport) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = locale === 'uz' ? 'Batafsil ochish' : locale === 'ru' ? 'Открыть' : 'Open details';
          btn.style.cssText =
            'margin-top:6px;padding:5px 10px;border-radius:6px;background:#047857;color:#fff;font-weight:600;font-size:11px;cursor:pointer;border:none;';
          btn.onclick = () => onSelectReport(report);
          popupEl.appendChild(btn);
        }

        marker.bindPopup(popupEl);
        group.addLayer(marker);
      }
    }
  }, [mode, reports, currentZoom, locale, onSelectReport]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Brauzer geolokatsiyani qo‘llab-quvvatlamaydi.');
      return;
    }
    setGeoStatus('Joylashuv aniqlanmoqda...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGeoStatus(null);
        mapRef.current?.setView([lat, lng], 16, { animate: true });
        onSelectCoords?.(lat, lng);
      },
      () => {
        setGeoStatus('Joylashuvga ruxsat berilmadi. Xaritadan qo‘lda belgilang.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-slate-100 dark:bg-[#131A18]">
      <div ref={containerRef} className={`w-full ${heightClass}`} />

      {mode === 'picker' && (
        <div className="absolute right-3 top-3 z-[400] flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-sm hover:bg-slate-50 dark:hover:bg-[#1A2420]"
          >
            <LocateFixed className="h-3.5 w-3.5 text-emerald-600" />
            <span>Mening joylashuvim</span>
          </button>
          {geoStatus && (
            <div className="rounded-md bg-white/95 dark:bg-[#131A18]/95 px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1F2B27]">
              {geoStatus}
            </div>
          )}
        </div>
      )}

      {mode === 'explorer' && reports.length === 0 && (
        <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-[400] flex justify-center">
          <div className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-white/95 dark:bg-[#131A18]/95 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-sm">
            {locale === 'uz'
              ? 'Tanlangan filtrlar bo‘yicha xaritada murojaatlar topilmadi.'
              : locale === 'ru'
                ? 'По выбранным фильтрам обращения на карте не найдены.'
                : 'No reports match the current map filters.'}
          </div>
        </div>
      )}
    </div>
  );
};
