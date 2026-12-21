/**
 * Zero-dependency ISO/IEC 18004 QR Code Generator (Byte mode, EC Level M, Versions 1-10)
 * Renders crisp scannable QR codes offline onto any <canvas> element.
 */
(function (global) {
  'use strict';

  // GF(256) exp/log tables with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  // Error Correction Level M block specs for Versions 1..10
  // Format: [ecPerBlock, [[numBlocks, dataCodewordsPerBlock], ...], maxBytePayload]
  const VERSION_SPECS_M = [
    null,
    [10, [[1, 16]], 14],
    [16, [[1, 28]], 26],
    [26, [[1, 44]], 42],
    [18, [[2, 32]], 62],
    [24, [[2, 43]], 84],
    [16, [[4, 27]], 106],
    [18, [[4, 31]], 122],
    [22, [[2, 38], [2, 39]], 152],
    [22, [[3, 36], [2, 37]], 180],
    [26, [[4, 43], [1, 44]], 213],
  ];

  // Fallback EC Level L for very long URLs (Versions 1..10)
  const VERSION_SPECS_L = [
    null,
    [7, [[1, 19]], 17],
    [10, [[1, 34]], 32],
    [15, [[1, 55]], 53],
    [20, [[1, 80]], 78],
    [26, [[1, 108]], 106],
    [18, [[2, 68]], 134],
    [20, [[2, 78]], 154],
    [24, [[2, 97]], 192],
    [30, [[2, 116]], 230],
    [18, [[2, 68], [2, 69]], 271],
  ];

  const ALIGNMENT_POS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
  ];

  // Format bits: EC Level M = 00, EC Level L = 01
  function getFormatBits(ecLevelBits, mask) {
    const data = (ecLevelBits << 3) | mask;
    let d = data << 10;
    const gen = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((d >> i) & 1) d ^= gen << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function getVersionBits(version) {
    let d = version << 12;
    const gen = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((d >> i) & 1) d ^= gen << (i - 12);
    }
    return (version << 12) | d;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    const encoded = unescape(encodeURIComponent(str));
    const out = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) out[i] = encoded.charCodeAt(i);
    return out;
  }

  function chooseVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      if (byteLen <= VERSION_SPECS_M[v][2]) {
        return { version: v, spec: VERSION_SPECS_M[v], ecLevelBits: 0b00 };
      }
    }
    for (let v = 1; v <= 10; v++) {
      if (byteLen <= VERSION_SPECS_L[v][2]) {
        return { version: v, spec: VERSION_SPECS_L[v], ecLevelBits: 0b01 };
      }
    }
    throw new Error('QR 資料長度超過支援上限');
  }

  function buildCodewords(bytes, spec) {
    const [ecPerBlock, groups] = spec;
    let totalData = 0;
    for (const [count, len] of groups) totalData += count * len;

    // Bit buffer
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    // Byte mode indicator (0100) + length (8 bits for v1..9, 16 bits for v10+)
    const lenBits = totalData >= 200 ? 16 : 8; // Check version below instead
    pushBits(0b0100, 4);
    pushBits(bytes.length, lenBits === 16 && bytes.length < 256 ? 16 : 8);
    // Wait: exact spec says v1-9 use 8 bits, v10-26 use 16 bits. Handle via spec caller!
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataBytes.push(byte);
    }

    const pads = [0xec, 0x11];
    let p = 0;
    while (dataBytes.length < totalData) {
      dataBytes.push(pads[p & 1]);
      p++;
    }

    // Split into blocks & compute RS ECC
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [count, len] of groups) {
      for (let i = 0; i < count; i++) {
        const block = dataBytes.slice(offset, offset + len);
        offset += len;
        dataBlocks.push(block);
        ecBlocks.push(rsEncode(block, ecPerBlock));
      }
    }

    // Interleave
    const out = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const b of dataBlocks) {
        if (i < b.length) out.push(b[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const e of ecBlocks) out.push(e[i]);
    }
    return out;
  }

  function buildCodewordsForVersion(bytes, version, spec) {
    const [ecPerBlock, groups] = spec;
    let totalData = 0;
    for (const [count, len] of groups) totalData += count * len;

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4);
    pushBits(bytes.length, version >= 10 ? 16 : 8);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataBytes.push(byte);
    }

    const pads = [0xec, 0x11];
    let p = 0;
    while (dataBytes.length < totalData) {
      dataBytes.push(pads[p & 1]);
      p++;
    }

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [count, len] of groups) {
      for (let i = 0; i < count; i++) {
        const block = dataBytes.slice(offset, offset + len);
        offset += len;
        dataBlocks.push(block);
        ecBlocks.push(rsEncode(block, ecPerBlock));
      }
    }

    const out = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const b of dataBlocks) if (i < b.length) out.push(b[i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const e of ecBlocks) out.push(e[i]);
    }
    return out;
  }

  function createMatrix(version) {
    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, v) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      modules[r][c] = v ? 1 : 0;
      isFunc[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const outer = dr === -1 || dr === 7 || dc === -1 || dc === 7;
          const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const center = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(r, c, !outer && (border || center));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0;
      setFunc(6, i, bit);
      setFunc(i, 6, bit);
    }

    // Alignment patterns
    const pos = ALIGNMENT_POS[version];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) {
          continue;
        }
        const cr = pos[i];
        const cc = pos[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(cr + dr, cc + dc, dark);
          }
        }
      }
    }

    // Reserve format info areas
    for (let i = 0; i <= 8; i++) {
      if (!isFunc[8][i]) setFunc(8, i, 0);
      if (!isFunc[i][8]) setFunc(i, 8, 0);
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, 0);
      setFunc(size - 1 - i, 8, 0);
    }
    setFunc(size - 8, 8, 1); // Dark module

    // Reserve version info for version >= 7
    if (version >= 7) {
      const vb = getVersionBits(version);
      for (let i = 0; i < 18; i++) {
        const bit = (vb >> i) & 1;
        const r = Math.floor(i / 3);
        const c = (i % 3) + size - 11;
        setFunc(r, c, bit);
        setFunc(c, r, bit);
      }
    }

    return { size, modules, isFunc };
  }

  function applyFormatBits(modules, size, ecLevelBits, mask) {
    const bits = getFormatBits(ecLevelBits, mask);
    for (let i = 0; i < 15; i++) {
      const bit = (bits >> i) & 1;
      if (i < 6) modules[i][8] = bit;
      else if (i < 8) modules[i + 1][8] = bit;
      else modules[size - 15 + i][8] = bit;

      if (i < 8) modules[8][size - i - 1] = bit;
      else if (i < 9) modules[8][15 - i] = bit;
      else modules[8][14 - i] = bit;
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function penaltyScore(modules, size) {
    let score = 0;
    // Rule 1: runs of 5+
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (modules[r][c] === modules[r][c - 1]) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (modules[r][c] === modules[r - 1][c]) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = modules[r][c];
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4: dark ratio balance
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) dark += modules[r][c];
    }
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    const bytes = utf8Bytes(String(text || ''));
    const { version, spec, ecLevelBits } = chooseVersion(bytes.length);
    const codewords = buildCodewordsForVersion(bytes, version, spec);
    const base = createMatrix(version);
    const { size, isFunc } = base;

    // Place data bits in zigzag order
    const placed = base.modules.map((row) => new Uint8Array(row));
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = upward ? size - 1 - i : i;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!isFunc[r][c]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            placed[r][c] = bit;
          }
        }
      }
      upward = !upward;
    }

    let bestMask = 0;
    let bestScore = Infinity;
    let bestModules = null;

    for (let mask = 0; mask < 8; mask++) {
      const m = placed.map((row) => new Uint8Array(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskBit(mask, r, c)) {
            m[r][c] ^= 1;
          }
        }
      }
      applyFormatBits(m, size, ecLevelBits, mask);
      const s = penaltyScore(m, size);
      if (s < bestScore) {
        bestScore = s;
        bestMask = mask;
        bestModules = m;
      }
    }

    return { size, version, mask: bestMask, modules: bestModules };
  }

  function renderToCanvas(canvas, text, options = {}) {
    const margin = options.margin !== undefined ? options.margin : 4;
    const pixelSize = options.size || canvas.width || 240;
    const darkColor = options.darkColor || '#110d0a';
    const lightColor = options.lightColor || '#ffffff';

    const qr = encode(text);
    const totalModules = qr.size + margin * 2;
    const scale = Math.max(1, Math.floor(pixelSize / totalModules));
    const drawSize = totalModules * scale;

    canvas.width = drawSize;
    canvas.height = drawSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = lightColor;
    ctx.fillRect(0, 0, drawSize, drawSize);
    ctx.fillStyle = darkColor;

    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  // Expose minimal API
  void buildCodewords; // keep reference unused clean
  global.SimpleQR = { encode, renderToCanvas };
})(window);
