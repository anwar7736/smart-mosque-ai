'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { shareQrCode } from '../../lib/share-qr-code';

export default function QrPrintPage({
  eyebrow,
  title,
  description,
  targetPath,
  secondTargetPath,
  secondEyebrow,
  secondTitle,
  secondDescription,
}: {
  eyebrow: string;
  title: string;
  description: string;
  targetPath: string;
  secondTargetPath?: string;
  secondEyebrow?: string;
  secondTitle?: string;
  secondDescription?: string;
}) {
  const [origin, setOrigin] = useState('');
  const [shareError, setShareError] = useState('');
  const [shareNotice, setShareNotice] = useState('');

  useEffect(() => setOrigin(window.location.origin), []);

  async function shareLink() {
    if (!origin) return;
    const url = new URL(targetPath, origin).toString();
    setShareError('');
    setShareNotice('');
    try {
      const result = await shareQrCode('print-qr-code', title, description, url);
      if (result === 'copied') {
        setShareNotice('লিংক কপি হয়েছে। যাঁর সঙ্গে শেয়ার করতে চান তাঁকে পাঠান।');
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      setShareError(cause instanceof Error ? cause.message : 'লিংক শেয়ার করা যায়নি।');
    }
  }

  return (
    <main className="qr-print-page">
      <article className="qr-print-sheet">
        <div className="qr-print-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</div>
        <div className="qr-print-content">
          {secondTargetPath ? (
            <>
              <div className="qr-print-codes">
                <section className="qr-print-code-card">
                  <p className="mosque-eyebrow">{eyebrow}</p>
                  <h1>{title}</h1>
                  <div className="qr-print-code">
                    {origin && <QRCodeSVG id="print-qr-code-profile" value={new URL(targetPath, origin).toString()} size={280} level="H" includeMargin />}
                  </div>
                  <p className="qr-print-instruction">{secondEyebrow || 'মসজিদের তথ্য জানতে স্ক্যান করুন'}</p>
                  <p className="qr-print-url">{origin && new URL(targetPath, origin).toString()}</p>
                </section>
                <section className="qr-print-code-card">
                  <p className="mosque-eyebrow">{secondEyebrow}</p>
                  <h1>{secondTitle}</h1>
                  <div className="qr-print-code">
                    {origin && <QRCodeSVG id="print-qr-code-donation" value={new URL(secondTargetPath, origin).toString()} size={280} level="H" includeMargin />}
                  </div>
                  <p className="qr-print-instruction">{secondDescription}</p>
                  <p className="qr-print-url">{origin && new URL(secondTargetPath, origin).toString()}</p>
                </section>
              </div>
              <p className="qr-print-description">{description}</p>
            </>
          ) : (
            <>
              <p className="mosque-eyebrow">{eyebrow}</p>
              <h1>{title}</h1>
              <p className="qr-print-description">{description}</p>
              <div className="qr-print-code">
                {origin && <QRCodeSVG id="print-qr-code" value={new URL(targetPath, origin).toString()} size={280} level="H" includeMargin />}
              </div>
              <p className="qr-print-instruction">ক্যামেরা দিয়ে QR কোডটি স্ক্যান করুন।</p>
              <p className="qr-print-url">{origin && new URL(targetPath, origin).toString()}</p>
            </>
          )}
        </div>
        <footer className="qr-print-footer">
          <span>নিরাপদ · সহজ · সমাজকেন্দ্রিক</span>
          <span>Smart MosqueAI</span>
        </footer>
      </article>
      <div className="qr-print-actions" aria-label="QR কোডের কাজ">
        <button type="button" className="mosque-primary-button" onClick={() => window.print()} disabled={!origin}>A4 পেজ প্রিন্ট করুন</button>
        <button type="button" className="mosque-secondary-button" onClick={() => void shareLink()} disabled={!origin}>QR শেয়ার করুন</button>
      </div>
      {shareNotice && <p className="qr-share-notice" role="status">{shareNotice}</p>}
      {shareError && <p className="mosque-inline-error" role="alert">{shareError}</p>}
    </main>
  );
}
