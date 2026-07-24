/*
 * Local QR code generator for ServiceNow Desktop Label Generator.
 *
 * This file is intentionally bundled with the extension and never loads code
 * from a CDN or calls an external QR API.
 *
 * Attribution:
 * The QR construction approach follows the QR Code Model 2 specification and
 * is adapted from public-domain/OSS techniques used by Project Nayuki's
 * "QR Code generator library" by Nayuki Minase.
 * Reference: https://www.nayuki.io/page/qr-code-generator-library
 *
 * Scope:
 * Supports byte-mode QR codes, error correction level L, versions 1-4.
 * This is more than enough for typical desktop serial numbers while keeping
 * the implementation small and auditable.
 */
(function () {
  "use strict";

  var VERSION_INFO = {
    1: { dataCodewords: 19, eccCodewords: 7 },
    2: { dataCodewords: 34, eccCodewords: 10 },
    3: { dataCodewords: 55, eccCodewords: 15 },
    4: { dataCodewords: 80, eccCodewords: 20 }
  };

  function make(text) {
    var payload = String(text || "");
    var bytes = utf8Bytes(payload);
    var version = chooseVersion(bytes.length);
    var data = makeDataCodewords(bytes, VERSION_INFO[version].dataCodewords);
    var ecc = reedSolomonComputeRemainder(data, VERSION_INFO[version].eccCodewords);
    var codewords = data.concat(ecc);
    var size = 21 + (version - 1) * 4;
    var modules = makeEmptyMatrix(size, false);
    var isFunction = makeEmptyMatrix(size, false);

    drawFunctionPatterns(modules, isFunction, version);
    drawCodewords(modules, isFunction, codewords);

    var bestMask = 0;
    var bestPenalty = Infinity;
    var bestModules = null;
    for (var mask = 0; mask < 8; mask++) {
      var trial = cloneMatrix(modules);
      applyMask(trial, isFunction, mask);
      drawFormatBits(trial, isFunction, mask);
      var penalty = getPenaltyScore(trial);
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestMask = mask;
        bestModules = trial;
      }
    }

    drawFormatBits(bestModules, isFunction, bestMask);
    return { size: size, modules: bestModules, text: payload };
  }

  function renderSvg(container, text, options) {
    if (!container) {
      throw new Error("QR container is missing.");
    }
    container.innerHTML = makeSvg(text, options || {});
  }

  function makeSvg(text, options) {
    var qr = make(text);
    var border = Number(options && options.border != null ? options.border : 4);
    var scale = Number(options && options.scale != null ? options.scale : 4);
    var outer = qr.size + border * 2;
    var dim = outer * scale;
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Serial number QR code" viewBox="0 0 ' + outer + " " + outer + '" width="' + dim + '" height="' + dim + '" shape-rendering="crispEdges">',
      '<rect width="100%" height="100%" fill="#fff"/>'
    ];
    for (var y = 0; y < qr.size; y++) {
      var x = 0;
      while (x < qr.size) {
        if (!qr.modules[y][x]) {
          x++;
          continue;
        }
        var start = x;
        while (x < qr.size && qr.modules[y][x]) {
          x++;
        }
        parts.push('<rect x="' + (start + border) + '" y="' + (y + border) + '" width="' + (x - start) + '" height="1" fill="#111"/>');
      }
    }
    parts.push("</svg>");
    return parts.join("");
  }

  function renderCanvas(canvas, text, options) {
    var qr = make(text);
    var border = Number(options && options.border != null ? options.border : 4);
    var scale = Number(options && options.scale != null ? options.scale : 6);
    var size = (qr.size + border * 2) * scale;
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#111";
    for (var y = 0; y < qr.size; y++) {
      for (var x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) {
          ctx.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
        }
      }
    }
  }

  function chooseVersion(byteLength) {
    for (var version = 1; version <= 4; version++) {
      var capacityBits = VERSION_INFO[version].dataCodewords * 8;
      var neededBits = 4 + 8 + byteLength * 8;
      if (neededBits <= capacityBits) {
        return version;
      }
    }
    throw new Error("Serial number is too long for the bundled QR generator. Keep it under 78 bytes.");
  }

  function makeDataCodewords(bytes, dataCodewords) {
    var bits = [];
    appendBits(bits, 0x4, 4);
    appendBits(bits, bytes.length, 8);
    bytes.forEach(function (b) {
      appendBits(bits, b, 8);
    });

    var capacityBits = dataCodewords * 8;
    appendBits(bits, 0, Math.min(4, capacityBits - bits.length));
    while (bits.length % 8 !== 0) {
      bits.push(0);
    }

    var result = [];
    for (var i = 0; i < bits.length; i += 8) {
      result.push(bitsToByte(bits.slice(i, i + 8)));
    }
    for (var pad = 0; result.length < dataCodewords; pad++) {
      result.push(pad % 2 === 0 ? 0xec : 0x11);
    }
    return result;
  }

  function appendBits(bits, value, length) {
    for (var i = length - 1; i >= 0; i--) {
      bits.push((value >>> i) & 1);
    }
  }

  function bitsToByte(bits) {
    var result = 0;
    for (var i = 0; i < bits.length; i++) {
      result = (result << 1) | bits[i];
    }
    return result;
  }

  function utf8Bytes(text) {
    if (typeof TextEncoder !== "undefined") {
      return Array.prototype.slice.call(new TextEncoder().encode(text));
    }
    var bytes = [];
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return bytes;
  }

  function makeEmptyMatrix(size, value) {
    var matrix = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      for (var x = 0; x < size; x++) {
        row.push(value);
      }
      matrix.push(row);
    }
    return matrix;
  }

  function cloneMatrix(matrix) {
    return matrix.map(function (row) {
      return row.slice();
    });
  }

  function setFunctionModule(modules, isFunction, x, y, dark) {
    modules[y][x] = !!dark;
    isFunction[y][x] = true;
  }

  function drawFunctionPatterns(modules, isFunction, version) {
    var size = modules.length;
    drawFinderPattern(modules, isFunction, 3, 3);
    drawFinderPattern(modules, isFunction, size - 4, 3);
    drawFinderPattern(modules, isFunction, 3, size - 4);

    for (var i = 0; i < size; i++) {
      if (!isFunction[6][i]) {
        setFunctionModule(modules, isFunction, i, 6, i % 2 === 0);
      }
      if (!isFunction[i][6]) {
        setFunctionModule(modules, isFunction, 6, i, i % 2 === 0);
      }
    }

    var alignment = {
      2: [6, 18],
      3: [6, 22],
      4: [6, 26]
    }[version] || [];
    for (var a = 0; a < alignment.length; a++) {
      for (var b = 0; b < alignment.length; b++) {
        var x = alignment[a];
        var y = alignment[b];
        var nearTop = y < 9;
        var nearLeft = x < 9;
        var nearRight = x > size - 10;
        if ((nearTop && nearLeft) || (nearTop && nearRight) || (!nearTop && nearLeft)) {
          continue;
        }
        drawAlignmentPattern(modules, isFunction, x, y);
      }
    }

    setFunctionModule(modules, isFunction, 8, size - 8, true);
    reserveFormatAreas(isFunction);
  }

  function drawFinderPattern(modules, isFunction, centerX, centerY) {
    var size = modules.length;
    for (var dy = -4; dy <= 4; dy++) {
      for (var dx = -4; dx <= 4; dx++) {
        var x = centerX + dx;
        var y = centerY + dy;
        if (x < 0 || x >= size || y < 0 || y >= size) {
          continue;
        }
        var dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunctionModule(modules, isFunction, x, y, dist !== 2 && dist !== 4);
      }
    }
  }

  function drawAlignmentPattern(modules, isFunction, centerX, centerY) {
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        var dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunctionModule(modules, isFunction, centerX + dx, centerY + dy, dist !== 1);
      }
    }
  }

  function reserveFormatAreas(isFunction) {
    var size = isFunction.length;
    for (var i = 0; i <= 8; i++) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
    for (var j = 0; j < 8; j++) {
      isFunction[8][size - 1 - j] = true;
      isFunction[size - 1 - j][8] = true;
    }
  }

  function drawCodewords(modules, isFunction, codewords) {
    var bits = [];
    codewords.forEach(function (cw) {
      appendBits(bits, cw, 8);
    });

    var size = modules.length;
    var bitIndex = 0;
    var upward = true;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) {
        right--;
      }
      for (var vert = 0; vert < size; vert++) {
        var y = upward ? size - 1 - vert : vert;
        for (var j = 0; j < 2; j++) {
          var x = right - j;
          if (isFunction[y][x]) {
            continue;
          }
          modules[y][x] = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
          bitIndex++;
        }
      }
      upward = !upward;
    }
  }

  function applyMask(modules, isFunction, mask) {
    var size = modules.length;
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        if (!isFunction[y][x] && maskBit(mask, x, y)) {
          modules[y][x] = !modules[y][x];
        }
      }
    }
  }

  function maskBit(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5: return ((x * y) % 2 + (x * y) % 3) === 0;
      case 6: return (((x * y) % 2 + (x * y) % 3) % 2) === 0;
      case 7: return (((x + y) % 2 + (x * y) % 3) % 2) === 0;
      default: throw new Error("Invalid QR mask.");
    }
  }

  function drawFormatBits(modules, isFunction, mask) {
    var size = modules.length;
    var bits = getFormatBits(mask);
    for (var i = 0; i <= 5; i++) {
      setFunctionModule(modules, isFunction, 8, i, getBit(bits, i));
    }
    setFunctionModule(modules, isFunction, 8, 7, getBit(bits, 6));
    setFunctionModule(modules, isFunction, 8, 8, getBit(bits, 7));
    setFunctionModule(modules, isFunction, 7, 8, getBit(bits, 8));
    for (var a = 9; a < 15; a++) {
      setFunctionModule(modules, isFunction, 14 - a, 8, getBit(bits, a));
    }
    for (var b = 0; b < 8; b++) {
      setFunctionModule(modules, isFunction, size - 1 - b, 8, getBit(bits, b));
    }
    for (var c = 8; c < 15; c++) {
      setFunctionModule(modules, isFunction, 8, size - 15 + c, getBit(bits, c));
    }
    setFunctionModule(modules, isFunction, 8, size - 8, true);
  }

  function getFormatBits(mask) {
    var data = (1 << 3) | mask; // Error correction level L is binary 01.
    var rem = data;
    for (var i = 0; i < 10; i++) {
      rem = (rem << 1) ^ (((rem >>> 9) & 1) ? 0x537 : 0);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function getBit(value, index) {
    return ((value >>> index) & 1) !== 0;
  }

  function getPenaltyScore(modules) {
    var size = modules.length;
    var score = 0;
    var dark = 0;

    for (var y = 0; y < size; y++) {
      var runColor = modules[y][0];
      var runLength = 1;
      for (var x = 1; x < size; x++) {
        if (modules[y][x] === runColor) {
          runLength++;
        } else {
          if (runLength >= 5) {
            score += 3 + runLength - 5;
          }
          runColor = modules[y][x];
          runLength = 1;
        }
      }
      if (runLength >= 5) {
        score += 3 + runLength - 5;
      }
    }

    for (var x2 = 0; x2 < size; x2++) {
      var colColor = modules[0][x2];
      var colRun = 1;
      for (var y2 = 1; y2 < size; y2++) {
        if (modules[y2][x2] === colColor) {
          colRun++;
        } else {
          if (colRun >= 5) {
            score += 3 + colRun - 5;
          }
          colColor = modules[y2][x2];
          colRun = 1;
        }
      }
      if (colRun >= 5) {
        score += 3 + colRun - 5;
      }
    }

    for (var yy = 0; yy < size - 1; yy++) {
      for (var xx = 0; xx < size - 1; xx++) {
        var color = modules[yy][xx];
        if (color === modules[yy][xx + 1] && color === modules[yy + 1][xx] && color === modules[yy + 1][xx + 1]) {
          score += 3;
        }
      }
    }

    for (var py = 0; py < size; py++) {
      for (var px = 0; px < size; px++) {
        if (modules[py][px]) {
          dark++;
        }
        if (px + 10 < size && matchesFinderLikePattern(modules, px, py, 1, 0)) {
          score += 40;
        }
        if (py + 10 < size && matchesFinderLikePattern(modules, px, py, 0, 1)) {
          score += 40;
        }
      }
    }

    var total = size * size;
    var k = Math.abs(dark * 20 - total * 10) / total;
    score += Math.floor(k) * 10;
    return score;
  }

  function matchesFinderLikePattern(modules, x, y, dx, dy) {
    var pattern = [true, false, true, true, true, false, true, false, false, false, false];
    var reverse = [false, false, false, false, true, false, true, true, true, false, true];
    var normalMatch = true;
    var reverseMatch = true;
    for (var i = 0; i < 11; i++) {
      var value = modules[y + dy * i][x + dx * i];
      if (value !== pattern[i]) {
        normalMatch = false;
      }
      if (value !== reverse[i]) {
        reverseMatch = false;
      }
    }
    return normalMatch || reverseMatch;
  }

  function reedSolomonComputeRemainder(data, degree) {
    var generator = reedSolomonGenerator(degree);
    var result = new Array(degree).fill(0);
    data.forEach(function (b) {
      var factor = b ^ result.shift();
      result.push(0);
      for (var i = 0; i < degree; i++) {
        result[i] ^= gfMultiply(generator[i], factor);
      }
    });
    return result;
  }

  function reedSolomonGenerator(degree) {
    var result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    var root = 1;
    for (var i = 0; i < degree; i++) {
      for (var j = 0; j < result.length; j++) {
        result[j] = gfMultiply(result[j], root);
        if (j + 1 < result.length) {
          result[j] ^= result[j + 1];
        }
      }
      root = gfMultiply(root, 2);
    }
    return result;
  }

  function gfMultiply(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
  }

  window.ServiceNowDesktopQRCode = {
    make: make,
    makeSvg: makeSvg,
    renderSvg: renderSvg,
    renderCanvas: renderCanvas
  };
}());
