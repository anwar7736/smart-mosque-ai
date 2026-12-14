function toExcelValue(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'boolean') return value;

    return value === null || value === undefined ? '' : String(value);
}

export async function downloadExcelFile({headers, rows, fileName = 'table-export.xlsx', sheetName = 'Records'}) {
    try {
        if (!headers.length) throw new Error('Cannot export a worksheet without columns.');

        const writeXlsxFile = (await import('write-excel-file/browser')).default;
        const sheetData = [
            headers.map((header) => ({value: toExcelValue(header), fontWeight: 'bold'})),
            ...rows.map((row) => headers.map((_, index) => ({value: toExcelValue(row[index])}))),
        ];
        const columns = headers.map((header) => ({
            width: Math.min(Math.max(String(header || '').length + 2, 12), 36),
        }));
        const file = writeXlsxFile(sheetData, {sheetName, columns});
        const blob = await file.toBlob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
        console.error('Failed to export table as Excel:', error);
        window.alert('Excel ফাইল ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।');
    }
}
