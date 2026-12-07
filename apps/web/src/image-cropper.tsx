import { useEffect, useMemo, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { Modal, ErrorBox } from './components';
import { useLocale } from './i18n';

export function ImageCropper({
  file,
  source,
  busy,
  error,
  save,
  close,
  original,
}: {
  file?: File;
  source?: string;
  busy: boolean;
  error: string;
  save: (crop: Area) => void;
  close: () => void;
  original?: () => void;
}) {
  const { t } = useLocale();
  const url = useMemo(() => (file ? URL.createObjectURL(file) : source!), [file, source]);
  useEffect(
    () => () => {
      if (file) URL.revokeObjectURL(url);
    },
    [url, file],
  );
  const [crop, setCrop] = useState({ x: 0, y: 0 }),
    [zoom, setZoom] = useState(1),
    [aspect, setAspect] = useState(original ? 0 : 4 / 3),
    [naturalAspect, setNaturalAspect] = useState(1),
    [area, setArea] = useState<Area>();
  return (
    <Modal
      title={t('Choose image focus')}
      onClose={() => {
        if (!busy) close();
      }}
      className="image-cropper-modal"
    >
      <p className="hint">
        {t('Drag the image to choose the focus. Pinch or use the slider to zoom.')}
      </p>
      <div className="cropper-stage">
        <Cropper
          image={url}
          crop={crop}
          zoom={zoom}
          aspect={aspect || naturalAspect}
          onMediaLoaded={({ naturalWidth, naturalHeight }) =>
            setNaturalAspect(naturalWidth / naturalHeight)
          }
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={setArea}
          cropperProps={{ 'aria-label': t('Image crop') }}
        />
      </div>
      <div className="cropper-controls">
        <label>
          {t('Zoom')}
          <input
            type="range"
            aria-label={t('Zoom')}
            min={1}
            max={4}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <label>
          {t('Aspect ratio')}
          <select value={aspect} onChange={(e) => setAspect(Number(e.target.value))}>
            {original && <option value={0}>{t('Original proportions')}</option>}
            <option value={4 / 3}>4:3</option>
            <option value={1}>1:1</option>
            <option value={16 / 9}>16:9</option>
          </select>
        </label>
      </div>
      <ErrorBox message={error} />
      <footer className="editor-footer">
        {original && (
          <button type="button" className="secondary" disabled={busy} onClick={original}>
            {t('Use original')}
          </button>
        )}
        <button type="button" className="secondary" disabled={busy} onClick={close}>
          {t('Cancel')}
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy || !area}
          onClick={() => area && save(area)}
        >
          {t(busy ? 'Saving image…' : 'Use crop')}
        </button>
      </footer>
    </Modal>
  );
}
