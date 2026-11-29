import React, { useId, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { imagingService } from '../../services';
import type { ImagingStudy } from '../../types';
import { dobFromInput, isoDay } from '../../utils/clinicDate';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const MODALITIES: ImagingStudy['modality'][] = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'Others'];
const MAX_IMAGES = 3;
const MAX_SIDE = 1024;
/** The API takes 1 MB per request; the images are shrunk to stay well under it. */
const MAX_TOTAL_CHARS = 900_000;

/** Shrinks a picked image to at most 1024 px on its long side, as a JPEG data URL. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('This browser cannot read the image.'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name} is not an image.`));
    };
    img.src = url;
  });
}

interface Props {
  uhid: string;
  patientName: string;
  onClose(): void;
  onDone(study: ImagingStudy): void;
}

/** Records a study with its images. The AI reads the images as soon as it is saved. */
export const NewImagingDialog: React.FC<Props> = ({ uhid, patientName, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, setError, run } = useErAction();
  const [title, setTitle] = useState('');
  const [modality, setModality] = useState<ImagingStudy['modality']>('X-Ray');
  const [bodyPart, setBodyPart] = useState('');
  const [date, setDate] = useState(isoDay());
  const [radiologist, setRadiologist] = useState('');
  const [images, setImages] = useState<{ name: string; data: string }[]>([]);
  const [reading, setReading] = useState(false);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    setError(null);
    try {
      const picked = await Promise.all([...files].slice(0, MAX_IMAGES).map(async (f) => ({ name: f.name, data: await shrink(f) })));
      setImages(picked);
      if (files.length > MAX_IMAGES) setError(`Only the first ${MAX_IMAGES} images are kept.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The image could not be read.');
    } finally {
      setReading(false);
    }
  };

  const total = images.reduce((n, i) => n + i.data.length, 0);
  const problem = !title.trim()
    ? 'Name the study, e.g. Chest X-Ray PA.'
    : !bodyPart.trim()
      ? 'Give the body part.'
      : !date || date > isoDay()
        ? 'The study date cannot be in the future.'
        : !images.length
          ? 'Add at least one image.'
          : total > MAX_TOTAL_CHARS
            ? 'The images are too large together. Use fewer images.'
            : '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const saved = await run('save', () =>
      imagingService.create({
        uhid,
        title: title.trim(),
        modality,
        bodyPart: bodyPart.trim(),
        date: dobFromInput(date),
        radiologist: radiologist.trim(),
        status: 'Completed',
        thumbnailUrl: images[0].data,
        slices: images.map((i) => i.data),
      })
    );
    if (!saved) return;
    onDone(saved);
    onClose();
  };

  return (
    <LabDialogShell title="New imaging study" icon={<ScanLine size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body admit-body">
          <p className="rev-dlg-sub">{patientName} · the AI reads the images after you save</p>
          <div>
            <label className="form-label" htmlFor={`${uid}-title`}>Study *</label>
            <input id={`${uid}-title`} className="input-field" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chest X-Ray PA & Lateral" />
          </div>
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-mod`}>Modality</label>
              <select id={`${uid}-mod`} className="input-field" value={modality} onChange={(e) => setModality(e.target.value as ImagingStudy['modality'])}>
                {MODALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-part`}>Body part *</label>
              <input id={`${uid}-part`} className="input-field" maxLength={40} value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} placeholder="e.g. Chest" />
            </div>
          </div>
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-date`}>Study date</label>
              <input id={`${uid}-date`} className="input-field" type="date" max={isoDay()} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-rad`}>Radiologist</label>
              <input id={`${uid}-rad`} className="input-field" maxLength={60} value={radiologist} onChange={(e) => setRadiologist(e.target.value)} placeholder="Optional" />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-files`}>Images * (up to {MAX_IMAGES}; JPEG or PNG)</label>
            <input id={`${uid}-files`} className="input-field" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => void pick(e.target.files)} />
            {reading && <p className="admit-hint">Preparing the images…</p>}
            {images.length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                {images.map((i) => (
                  <img key={i.name} src={i.data} alt={i.name} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border-color)' }} />
                ))}
              </div>
            )}
          </div>
          {problem && (title || bodyPart || images.length > 0) && <p className="admit-hint">{problem}</p>}
        </div>
        {error && <p className="admit-error" role="alert">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null || reading}>
            {busy ? 'Saving…' : 'Save study'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
