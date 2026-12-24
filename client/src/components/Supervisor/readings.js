// Conservative text profiles. No unlabeled field order, units or device commands assumed.
export function parseReading(kind, raw) {
  const line = raw.trim().toUpperCase();
  if (kind === 'analyzer') {
    const pair = /^FAT\s*[:=]?\s*(\d{1,2}(?:\.\d{1,3})?)\s*%?[,;\s]+SNF\s*[:=]?\s*(\d{1,2}(?:\.\d{1,3})?)\s*%?$/.exec(line);
    if (!pair || +pair[1] < 0.1 || +pair[2] < 0.1 || +pair[1] + +pair[2] > 100) return null;
    return { fat: pair[1], snf: pair[2] };
  }
  if (kind !== 'scale') return null;
  const weight = /^(?:(ST|STABLE)[,\s]+)?(?:(NT|NET)[,\s:]+)?\+?\s*(\d{1,7}(?:\.\d{1,3})?)\s*(KG|G|L)$/.exec(line);
  if (!weight || +weight[3] <= 0) return null;
  return { value: weight[3], unit: weight[4], stable: Boolean(weight[1]) };
}

// Start a fresh decoder for every capture. Drop oversize or non-ASCII frames in full.
export function lineReader(onLine) {
  let line = '';
  let invalid = false;
  return bytes => {
    for (const byte of bytes) {
      if (byte === 10 || byte === 13) {
        if (invalid || line.trim()) onLine(invalid ? null : line);
        line = '';
        invalid = false;
      } else if (line.length >= 256 || (byte < 32 && byte !== 9) || byte > 126) {
        invalid = true;
      } else if (!invalid) line += String.fromCharCode(byte);
    }
  };
}
