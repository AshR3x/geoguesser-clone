import { useEffect, useRef, useState } from 'react';
import { Viewer } from '@photo-sphere-viewer/core';
import '@photo-sphere-viewer/core/index.css';
import { debug, warn } from '../logger.js';

export default function PanoramaViewer({ round }) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const [flatSrc, setFlatSrc] = useState(null);

  // 360 viewer: paint the thumbnail immediately, swap in the full image when ready.
  useEffect(() => {
    if (!round?.pano || !containerRef.current) return undefined;
    const initial = round.thumbUrl || round.imageUrl;
    debug('viewer', 'creating 360 viewer', {
      imageUrl: round.imageUrl,
      progressive: Boolean(round.thumbUrl),
    });
    const viewer = new Viewer({
      container: containerRef.current,
      panorama: initial,
      navbar: false,
      loadingImg: null,
      // Start at the horizon rather than wherever the image's centre happens
      // to point (often sky or pavement).
      defaultPitch: 0,
      defaultYaw: 0,
    });
    const onLoaded = () => debug('viewer', 'panorama loaded', { imageUrl: initial });
    const onError = (event) =>
      warn('viewer', 'panorama failed to load', {
        imageUrl: initial,
        error: String(event?.error || event),
      });
    viewer.addEventListener('panorama-loaded', onLoaded);
    viewer.addEventListener('panorama-error', onError);
    viewerRef.current = viewer;

    let fullImage = null;
    if (round.thumbUrl) {
      fullImage = new Image();
      fullImage.onload = () => {
        if (viewerRef.current !== viewer) return;
        debug('viewer', 'full image ready - swapping', { imageUrl: round.imageUrl });
        viewer
          .setPanorama(round.imageUrl, {
            showLoader: false,
            transition: { effect: 'fade', speed: 700 },
          })
          .catch((err) => warn('viewer', 'swap to full image failed', err));
      };
      fullImage.src = round.imageUrl;
    }

    return () => {
      if (fullImage) fullImage.onload = null;
      viewer.removeEventListener('panorama-loaded', onLoaded);
      viewer.removeEventListener('panorama-error', onError);
      viewer.destroy();
      viewerRef.current = null;
      debug('viewer', 'viewer destroyed');
    };
  }, [round?.imageUrl, round?.pano, round?.thumbUrl]);

  // Flat images: thumbnail first, full image once it finishes loading.
  useEffect(() => {
    if (!round || round.pano) return undefined;
    setFlatSrc(round.thumbUrl || round.imageUrl);
    if (!round.thumbUrl) return undefined;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setFlatSrc(round.imageUrl);
    };
    img.src = round.imageUrl;
    return () => {
      cancelled = true;
      img.onload = null;
    };
  }, [round?.imageUrl, round?.pano, round?.thumbUrl]);

  if (!round) return null;

  if (!round.pano) {
    const src = flatSrc || round.imageUrl;
    return (
      <div className="flat-viewer">
        <img className="flat-backdrop" src={src} alt="" aria-hidden="true" draggable="false" />
        <img className="flat-image" src={src} alt="Street-level view" draggable="false" />
      </div>
    );
  }

  return <div ref={containerRef} className="viewer" />;
}
