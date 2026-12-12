export async function shareQrCode(
  svgId: string,
  title: string,
  text: string,
  url: string,
): Promise<'shared' | 'copied'> {
  const svg = document.getElementById(svgId);
  if (!(svg instanceof SVGSVGElement)) {
    throw new Error('The QR code is not ready to share.');
  }

  const svgBlob = new Blob(
    [new XMLSerializer().serializeToString(svg)],
    { type: 'image/svg+xml;charset=utf-8' },
  );
  const imageUrl = URL.createObjectURL(svgBlob);
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();

    const canvas = document.createElement('canvas');
    const size = 1000;
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('QR image sharing is not supported in this browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.drawImage(image, 0, 0, size, size);
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The QR image could not be prepared for sharing.'));
      }, 'image/png');
    });
    const file = new File([png], 'smart-mosqueai-qr.png', { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ title, text, files: [file] });
      return 'shared';
    }

    if (navigator.share) {
      await navigator.share({ title, text, url });
      return 'shared';
    }

    await navigator.clipboard.writeText(url);
    return 'copied';
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
