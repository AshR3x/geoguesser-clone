import { config } from '../config.js';
import { logger } from '../logger.js';

const log = logger('provider:panoramax');
const API = 'https://api.panoramax.xyz/api';

// Panoramax is a federated, open street-level imagery catalogue.
// The search endpoint needs no API key.
export const panoramax = {
  name: 'panoramax',
  keyPrefix: 'pmx',
  enabled: () => true,

  async search({ bbox, limit = 80 }) {
    const url = `${API}/search?bbox=${bbox.join(',')}&limit=${limit}`;
    const started = Date.now();
    log.debug(`search bbox=${bbox.join(',')} limit=${limit}`);
    const res = await fetch(url, { headers: { 'User-Agent': config.userAgent } });
    if (!res.ok) {
      log.warn(`search failed status=${res.status} bbox=${bbox.join(',')}`);
      throw new Error(`Panoramax search failed (${res.status})`);
    }
    const data = await res.json();
    const features = data.features || [];

    const results = features.flatMap((feature) => {
      const props = feature.properties || {};
      if (props['geovisio:status'] && props['geovisio:status'] !== 'ready') return [];

      const [lon, lat] = feature.geometry?.coordinates || [];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];

      const imageUrl = feature.assets?.sd?.href || feature.assets?.hd?.href;
      if (!imageUrl) return [];

      // Small thumbnail used as a fallback when the full-size asset is slow.
      const fallbackUrl = feature.assets?.thumb?.href || null;

      // `properties.type` is not always present in search results, but the
      // field of view is a reliable 360° signal.
      const fov = props['pers:interior_orientation']?.field_of_view;
      const pano = props.type === 'equirectangular' || (Number.isFinite(fov) && fov >= 300);

      const producer =
        props['geovisio:producer'] ||
        (feature.providers || []).map((p) => p.name).filter(Boolean).join(', ') ||
        'Panoramax contributor';
      const license = props.license || 'unknown license';

      return [
        {
          key: `pmx_${feature.id}`,
          source: 'panoramax',
          sourceId: feature.id,
          lat,
          lon,
          imageUrl,
          fallbackUrl,
          pano,
          heading: Number.isFinite(props['view:azimuth']) ? props['view:azimuth'] : null,
          attribution: `${producer} · ${license} · via Panoramax`,
          license,
          sourceUrl: `https://api.panoramax.xyz/?pic=${feature.id}`,
        },
      ];
    });

    log.debug(
      `search done: ${results.length}/${features.length} usable in ${Date.now() - started}ms`,
    );
    return results;
  },
};
