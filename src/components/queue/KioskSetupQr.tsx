import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { kioskSetupLink } from '../../utils/queue';

/** A QR of the tablet's setup link. Shown with the key, once, right after a kiosk is added. */
export const KioskSetupQr: React.FC<{ kioskKey: string }> = ({ kioskKey }) => {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toString(kioskSetupLink(kioskKey), { type: 'svg', margin: 1 }).then(
      (out) => live && setSvg(out),
      () => live && setSvg('')
    );
    return () => {
      live = false;
    };
  }, [kioskKey]);
  if (!svg) return null;
  return (
    <figure style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
      <div
        role="img"
        aria-label="QR code that sets up the tablet kiosk"
        className="kiosk-qr"
        style={{ width: 132, height: 132, flexShrink: 0, background: '#fff', borderRadius: 'var(--radius-sm)', padding: 2 }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <figcaption style={{ fontSize: 'var(--fs-xs)', color: 'var(--green-dark)', lineHeight: 1.5 }}>Tablet kiosk: scan with the tablet's camera</figcaption>
    </figure>
  );
};
