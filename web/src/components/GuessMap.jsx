import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { debug } from '../logger.js';

const normalizeLng = (lng) => ((lng + 540) % 360) - 180;

const formatKm = (km) =>
  km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString()} km`;

export default function GuessMap({ guess, onGuess, disabled, truth, distanceKm, score }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const guessMarkerRef = useRef(null);
  const truthMarkerRef = useRef(null);
  const lineRef = useRef(null);
  const scoreControlRef = useRef(null);

  const onGuessRef = useRef(onGuess);
  onGuessRef.current = onGuess;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  useEffect(() => {
    const map = L.map(containerRef.current, {
      worldCopyJump: true,
      minZoom: 2,
      maxZoom: 16,
    }).setView([25, 10], 2);

    // Esri dark canvas: keyless dark basemap + label layer.
    const esriAttribution =
      'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      { attribution: esriAttribution, maxZoom: 16 },
    ).addTo(map);
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 16 },
    ).addTo(map);

    map.on('click', (e) => {
      if (disabledRef.current) return;
      const point = { lat: e.latlng.lat, lng: normalizeLng(e.latlng.lng) };
      debug('map', 'guess placed', point);
      onGuessRef.current?.(point);
    });

    mapRef.current = map;
    const timer = setTimeout(() => map.invalidateSize(), 50);

    // Keep the map crisp when the floating panel is resized.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (guessMarkerRef.current) {
      guessMarkerRef.current.remove();
      guessMarkerRef.current = null;
    }
    if (guess) {
      guessMarkerRef.current = L.circleMarker([guess.lat, guess.lng], {
        radius: 8,
        color: '#4da3ff',
        weight: 3,
        fillColor: '#4da3ff',
        fillOpacity: 0.9,
      })
        .addTo(map)
        .bindTooltip('Your guess', { direction: 'top' });
    }
  }, [guess]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    truthMarkerRef.current?.remove();
    truthMarkerRef.current = null;
    lineRef.current?.remove();
    lineRef.current = null;
    scoreControlRef.current?.remove();
    scoreControlRef.current = null;

    if (!truth) return;

    truthMarkerRef.current = L.circleMarker([truth.lat, truth.lng], {
      radius: 8,
      color: '#ff5d5d',
      weight: 3,
      fillColor: '#ff5d5d',
      fillOpacity: 0.9,
    })
      .addTo(map)
      .bindTooltip('Actual location', { direction: 'top' });

    if (!guess) {
      map.setView([truth.lat, truth.lng], Math.max(map.getZoom(), 4));
      return;
    }

    // Draw across the date line the short way instead of wrapping the globe.
    let truthLng = truth.lng;
    if (Math.abs(guess.lng - truth.lng) > 180) {
      truthLng = truth.lng + (guess.lng > truth.lng ? 360 : -360);
    }
    const points = [
      [guess.lat, guess.lng],
      [truth.lat, truthLng],
    ];

    lineRef.current = L.polyline(points, {
      color: '#ffd166',
      weight: 2.5,
      dashArray: '6 6',
    }).addTo(map);

    if (Number.isFinite(distanceKm)) {
      const control = L.control({ position: 'topright' });
      control.onAdd = () => {
        const badge = document.createElement('div');
        badge.className = 'map-score';
        const distance = document.createElement('span');
        distance.textContent = formatKm(distanceKm);
        const points = document.createElement('strong');
        points.textContent = `+${Math.round(score || 0).toLocaleString()} pts`;
        badge.append(distance, points);
        return badge;
      };
      control.addTo(map);
      scoreControlRef.current = control;
    }

    map.fitBounds(L.latLngBounds(points).pad(0.4), { maxZoom: 6 });
  }, [truth, guess, distanceKm, score]);

  return <div ref={containerRef} className="guess-map" />;
}
