import { config } from '../config.js';
import { logger } from '../logger.js';

const log = logger('provider:mapillary');
export const mapillary = {
  name: 'mapillary',
  keyPrefix: 'mly',
  enabled: () => Boolean(config.mapillaryToken),

  async search({ bbox, limit = 80 }) {
    const fields = 'id,geometry,thumb_2048_url,thumb_1024_url,is_pano,compass_angle,captured_at';
    const started = Date.now();
    log.debug(`search bbox=${bbox.join(',')} limit=${limit} token=set`);
    const url =
      `https://graph.mapillary.com/images?access_token=${encodeURIComponent(config.mapillaryToken)}` +
      `&bbox=${bbox.join(',')}&limit=${Math.min(limit, 100)}&fields=${fields}`;
    const res = await fetch(url, { headers: { 'User-Agent': config.userAgent } });
    if (!res.ok) {
      log.warn(`search failed status=${res.status} bbox=${bbox.join(',')}`);
      throw new Error(`Mapillary search failed (${res.status})`);
    }
    const data = await res.json();

    const results = (data.data || []).flatMap((img) => {
      const [lon, lat] = img.geometry?.coordinates || [];
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !img.thumb_2048_url) return [];
      return [
        {
          key: `mly_${img.id}`,
          source: 'mapillary',
          sourceId: img.id,
          lat,
          lon,
          imageUrl: img.thumb_2048_url,
          fallbackUrl: img.thumb_1024_url || null,
          pano: Boolean(img.is_pano),
          heading: Number.isFinite(img.compass_angle) ? img.compass_angle : null,
          attribution: 'Mapillary contributors · CC BY-SA 4.0 · via Mapillary',
          license: 'CC BY-SA 4.0',
          sourceUrl: `https://www.mapillary.com/app/?pKey=${img.id}`,
        },
      ];
    });

    log.debug(`search done: ${results.length} usable in ${Date.now() - started}ms`);
    return results;
  },
};
