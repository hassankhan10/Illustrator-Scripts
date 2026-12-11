#target illustrator
/*
 * QR Code Generator for Adobe Illustrator
 * ----------------------------------------
 * - Generates a standard, scannable QR code as ONE compound path (vector)
 * - NO background: only the dark modules are drawn
 * - Colour options: Black, White, or any custom HEX code (#RGB or #RRGGBB)
 * - Error-correction level L / M / Q / H, custom size in points
 *
 * Usage: File > Scripts > Other Script... > pick this file.
 *
 * Tip: a QR code needs strong contrast to scan. White works on dark
 * backgrounds; dark colours work on light ones.
 */

// ===========================================================================
//  QR ENCODER (byte mode, versions 1-40, ECC L/M/Q/H, automatic mask choice)
//  Pure ExtendScript (ES3) - no external libraries.
// ===========================================================================

var ECC_CODEWORDS_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], // L
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28], // M
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], // Q
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]  // H
];

var NUM_ERROR_CORRECTION_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25], // L
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49], // M
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68], // Q
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]  // H
];

var ECC_FORMAT_BITS = [1, 0, 3, 2]; // L, M, Q, H

function getNumRawDataModules(ver) {
    var result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
        var numAlign = Math.floor(ver / 7) + 2;
        result -= (25 * numAlign - 10) * numAlign - 55;
        if (ver >= 7) result -= 36;
    }
    return result;
}

function getNumDataCodewords(ver, ecl) {
    return Math.floor(getNumRawDataModules(ver) / 8) -
        ECC_CODEWORDS_PER_BLOCK[ecl][ver] * NUM_ERROR_CORRECTION_BLOCKS[ecl][ver];
}

function gfMultiply(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11D);
        z ^= ((y >>> i) & 1) * x;
    }
    return z;
}

function rsComputeDivisor(degree) {
    var result = [], i, j;
    for (i = 0; i < degree - 1; i++) result.push(0);
    result.push(1);
    var root = 1;
    for (i = 0; i < degree; i++) {
        for (j = 0; j < degree; j++) {
            result[j] = gfMultiply(result[j], root);
            if (j + 1 < degree) result[j] ^= result[j + 1];
        }
        root = gfMultiply(root, 0x02);
    }
    return result;
}

function rsComputeRemainder(data, divisor) {
    var result = [], i, j;
    for (i = 0; i < divisor.length; i++) result.push(0);
    for (i = 0; i < data.length; i++) {
        var factor = data[i] ^ result.shift();
        result.push(0);
        for (j = 0; j < divisor.length; j++) result[j] ^= gfMultiply(divisor[j], factor);
    }
    return result;
}

function getAlignmentPositions(ver, size) {
    if (ver == 1) return [];
    var numAlign = Math.floor(ver / 7) + 2;
    var step = (ver == 32) ? 26 : Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
    var result = [6];
    for (var pos = size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
    return result;
}

function bit(x, i) { return ((x >>> i) & 1) != 0; }

function appendBits(buf, val, len) {
    for (var i = len - 1; i >= 0; i--) buf.push((val >>> i) & 1);
}

function linePenalty(line) {
    var r = 0, run = 1, i, j;
    for (i = 1; i < line.length; i++) {
        if (line[i] == line[i - 1]) {
            run++;
            if (run == 5) r += 3; else if (run > 5) r++;
        } else run = 1;
    }
    var p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    var p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (i = 0; i + 11 <= line.length; i++) {
        var m1 = true, m2 = true;
        for (j = 0; j < 11; j++) {
            if (line[i + j] != p1[j]) m1 = false;
            if (line[i + j] != p2[j]) m2 = false;
        }
        if (m1) r += 40;
        if (m2) r += 40;
    }
    return r;
}

// bytes: array of 0-255 values, ecl: 0=L 1=M 2=Q 3=H
// returns { size: N, modules: [row][col] booleans (true = dark) }
function qrEncode(bytes, ecl) {
    var ver, ccBits, capacityBits;
    for (ver = 1; ; ver++) {
        if (ver > 40) throw new Error("The text is too long to fit in a QR code at this error-correction level.");
        ccBits = (ver <= 9) ? 8 : 16;
        capacityBits = getNumDataCodewords(ver, ecl) * 8;
        if (4 + ccBits + bytes.length * 8 <= capacityBits) break;
    }

    // ---- bit stream
    var bb = [], i, j, x, y;
    appendBits(bb, 4, 4);                 // byte mode
    appendBits(bb, bytes.length, ccBits); // length
    for (i = 0; i < bytes.length; i++) appendBits(bb, bytes[i], 8);
    appendBits(bb, 0, Math.min(4, capacityBits - bb.length));
    appendBits(bb, 0, (8 - bb.length % 8) % 8);
    for (var pad = 0xEC; bb.length < capacityBits; pad ^= 0xEC ^ 0x11) appendBits(bb, pad, 8);

    var data = [];
    for (i = 0; i < bb.length / 8; i++) data.push(0);
    for (i = 0; i < bb.length; i++) data[i >>> 3] |= bb[i] << (7 - (i & 7));

    // ---- error correction + interleave
    var numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl][ver];
    var blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecl][ver];
    var rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
    var numShortBlocks = numBlocks - rawCodewords % numBlocks;
    var shortBlockLen = Math.floor(rawCodewords / numBlocks);
    var blocks = [], rsDiv = rsComputeDivisor(blockEccLen), k = 0;
    for (i = 0; i < numBlocks; i++) {
        var dat = data.slice(k, k + shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1));
        k += dat.length;
        var ecc = rsComputeRemainder(dat, rsDiv);
        if (i < numShortBlocks) dat.push(0);
        blocks.push(dat.concat(ecc));
    }
    var all = [];
    for (i = 0; i < blocks[0].length; i++) {
        for (j = 0; j < blocks.length; j++) {
            if (i != shortBlockLen - blockEccLen || j >= numShortBlocks) all.push(blocks[j][i]);
        }
    }

    // ---- matrix
    var size = ver * 4 + 17;
    var modules = [], isFn = [];
    for (y = 0; y < size; y++) {
        modules.push([]); isFn.push([]);
        for (x = 0; x < size; x++) { modules[y].push(false); isFn[y].push(false); }
    }

    function setFn(px, py, dark) { modules[py][px] = dark; isFn[py][px] = true; }

    function drawFinder(cx, cy) {
        for (var dy = -4; dy <= 4; dy++) {
            for (var dx = -4; dx <= 4; dx++) {
                var dist = Math.max(Math.abs(dx), Math.abs(dy));
                var xx = cx + dx, yy = cy + dy;
                if (xx >= 0 && xx < size && yy >= 0 && yy < size) setFn(xx, yy, dist != 2 && dist != 4);
            }
        }
    }

    function drawAlignment(cx, cy) {
        for (var dy = -2; dy <= 2; dy++)
            for (var dx = -2; dx <= 2; dx++)
                setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) != 1);
    }

    function drawFormatBits(mask) {
        var d = (ECC_FORMAT_BITS[ecl] << 3) | mask;
        var rem = d, n;
        for (n = 0; n < 10; n++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        var bits = ((d << 10) | rem) ^ 0x5412;
        for (n = 0; n <= 5; n++) setFn(8, n, bit(bits, n));
        setFn(8, 7, bit(bits, 6));
        setFn(8, 8, bit(bits, 7));
        setFn(7, 8, bit(bits, 8));
        for (n = 9; n < 15; n++) setFn(14 - n, 8, bit(bits, n));
        for (n = 0; n < 8; n++) setFn(size - 1 - n, 8, bit(bits, n));
        for (n = 8; n < 15; n++) setFn(8, size - 15 + n, bit(bits, n));
        setFn(8, size - 8, true);
    }

    function drawVersion() {
        if (ver < 7) return;
        var rem = ver, n;
        for (n = 0; n < 12; n++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
        var bits = (ver << 12) | rem;
        for (n = 0; n < 18; n++) {
            var c = bit(bits, n);
            var a = size - 11 + n % 3, b = Math.floor(n / 3);
            setFn(a, b, c);
            setFn(b, a, c);
        }
    }

    // function patterns
    for (i = 0; i < size; i++) { setFn(6, i, i % 2 == 0); setFn(i, 6, i % 2 == 0); }
    drawFinder(3, 3); drawFinder(size - 4, 3); drawFinder(3, size - 4);
    var ap = getAlignmentPositions(ver, size), na = ap.length;
    for (i = 0; i < na; i++) {
        for (j = 0; j < na; j++) {
            if (!((i == 0 && j == 0) || (i == 0 && j == na - 1) || (i == na - 1 && j == 0)))
                drawAlignment(ap[i], ap[j]);
        }
    }
    drawFormatBits(0);
    drawVersion();

    // data codewords (zig-zag)
    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
        if (right == 6) right = 5;
        for (var vert = 0; vert < size; vert++) {
            for (j = 0; j < 2; j++) {
                x = right - j;
                var upward = ((right + 1) & 2) == 0;
                y = upward ? size - 1 - vert : vert;
                if (!isFn[y][x] && idx < all.length * 8) {
                    modules[y][x] = bit(all[idx >>> 3], 7 - (idx & 7));
                    idx++;
                }
            }
        }
    }

    function applyMask(mask) {
        for (var yy = 0; yy < size; yy++) {
            for (var xx = 0; xx < size; xx++) {
                var inv;
                switch (mask) {
                    case 0: inv = (xx + yy) % 2 == 0; break;
                    case 1: inv = yy % 2 == 0; break;
                    case 2: inv = xx % 3 == 0; break;
                    case 3: inv = (xx + yy) % 3 == 0; break;
                    case 4: inv = (Math.floor(xx / 3) + Math.floor(yy / 2)) % 2 == 0; break;
                    case 5: inv = xx * yy % 2 + xx * yy % 3 == 0; break;
                    case 6: inv = (xx * yy % 2 + xx * yy % 3) % 2 == 0; break;
                    default: inv = ((xx + yy) % 2 + xx * yy % 3) % 2 == 0; break;
                }
                if (!isFn[yy][xx] && inv) modules[yy][xx] = !modules[yy][xx];
            }
        }
    }

    function penalty() {
        var r = 0, xx, yy, dir, line, dark = 0;
        for (dir = 0; dir < 2; dir++) {
            for (yy = 0; yy < size; yy++) {
                line = [];
                for (xx = 0; xx < size; xx++) line.push((dir == 0 ? modules[yy][xx] : modules[xx][yy]) ? 1 : 0);
                r += linePenalty(line);
            }
        }
        for (yy = 0; yy < size; yy++) {
            for (xx = 0; xx < size; xx++) {
                if (modules[yy][xx]) dark++;
                if (xx < size - 1 && yy < size - 1) {
                    var c = modules[yy][xx];
                    if (c == modules[yy][xx + 1] && c == modules[yy + 1][xx] && c == modules[yy + 1][xx + 1]) r += 3;
                }
            }
        }
        var total = size * size;
        r += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
        return r;
    }

    // choose best mask
    var bestMask = 0, bestPen = 1e9;
    for (var m = 0; m < 8; m++) {
        applyMask(m);
        drawFormatBits(m);
        var p = penalty();
        if (p < bestPen) { bestPen = p; bestMask = m; }
        applyMask(m); // undo
    }
    applyMask(bestMask);
    drawFormatBits(bestMask);

    return { size: size, modules: modules, version: ver };
}

function toUtf8Bytes(str) {
    var out = [], enc = encodeURIComponent(str), i = 0;
    while (i < enc.length) {
        if (enc.charAt(i) == "%") { out.push(parseInt(enc.substr(i + 1, 2), 16)); i += 3; }
        else { out.push(enc.charCodeAt(i)); i++; }
    }
    return out;
}

// ===========================================================================
//  COLOUR HELPERS
// ===========================================================================

function parseHex(s) {
    s = String(s).replace(/^\s+|\s+$/g, "").replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(s)) {
        s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    }
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return [parseInt(s.substr(0, 2), 16), parseInt(s.substr(2, 2), 16), parseInt(s.substr(4, 2), 16)];
}

// ===========================================================================
//  DRAWING (Illustrator)  -  one compound path, no background
// ===========================================================================

function drawQr(qr, sizePt, rgb) {
    var doc = (app.documents.length > 0) ? app.activeDocument : app.documents.add();
    var layer = doc.activeLayer;
    if (layer.locked || !layer.visible) {
        throw new Error("The active layer is locked or hidden. Unlock/show it and run the script again.");
    }

    var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect; // [L, T, R, B]
    var cx = (ab[0] + ab[2]) / 2, cy = (ab[1] + ab[3]) / 2;
    var m = sizePt / qr.size;
    var left0 = cx - sizePt / 2, top0 = cy + sizePt / 2;

    var cp = layer.compoundPathItems.add();
    var x, y, start;
    for (y = 0; y < qr.size; y++) {
        x = 0;
        while (x < qr.size) {
            if (qr.modules[y][x]) {
                start = x;
                while (x < qr.size && qr.modules[y][x]) x++;
                cp.pathItems.rectangle(top0 - y * m, left0 + start * m, (x - start) * m, m);
            } else x++;
        }
    }

    var col = new RGBColor();
    col.red = rgb[0]; col.green = rgb[1]; col.blue = rgb[2];
    var first = cp.pathItems[0];
    first.filled = true;
    first.fillColor = col;
    first.stroked = false;
    cp.name = "QR Code";

    app.activeDocument.selection = null;
    cp.selected = true;
    app.redraw();
}

// ===========================================================================
//  USER INTERFACE
// ===========================================================================

function main() {
    var w = new Window("dialog", "QR Code Generator");
    w.orientation = "column";
    w.alignChildren = "fill";

    // --- content
    var pContent = w.add("panel", undefined, "Content (URL or text)");
    pContent.alignChildren = "fill";
    pContent.margins = [12, 18, 12, 12];
    var txt = pContent.add("edittext", undefined, "https://example.com", { multiline: true });
    txt.preferredSize = [360, 60];

    // --- options
    var pOpt = w.add("panel", undefined, "Options");
    pOpt.alignChildren = "left";
    pOpt.margins = [12, 18, 12, 12];

    var gEcc = pOpt.add("group");
    gEcc.add("statictext", undefined, "Error correction:");
    var ddEcc = gEcc.add("dropdownlist", undefined, ["L - Low (7%)", "M - Medium (15%)", "Q - Quartile (25%)", "H - High (30%)"]);
    ddEcc.selection = 1;

    var gSize = pOpt.add("group");
    gSize.add("statictext", undefined, "Size (pt):");
    var etSize = gSize.add("edittext", undefined, "200");
    etSize.characters = 8;

    // --- colour
    var pCol = w.add("panel", undefined, "Colour");
    pCol.alignChildren = "left";
    pCol.margins = [12, 18, 12, 12];

    var gRadios = pCol.add("group");
    var rbBlack = gRadios.add("radiobutton", undefined, "Black");
    var rbWhite = gRadios.add("radiobutton", undefined, "White");
    var rbCustom = gRadios.add("radiobutton", undefined, "Custom HEX");
    rbBlack.value = true;

    var gHex = pCol.add("group");
    gHex.add("statictext", undefined, "HEX code:");
    var etHex = gHex.add("edittext", undefined, "#000000");
    etHex.characters = 10;
    etHex.enabled = false;
    var frame = gHex.add("group");
    frame.margins = 1;
    try { frame.graphics.backgroundColor = frame.graphics.newBrush(frame.graphics.BrushType.SOLID_COLOR, [0.5, 0.5, 0.5, 1]); } catch (e1) { }
    var swatch = frame.add("group");
    swatch.preferredSize = [26, 20];

    pCol.add("statictext", undefined, "No background is created - only the code itself is drawn.");

    function currentRgb() {
        if (rbBlack.value) return [0, 0, 0];
        if (rbWhite.value) return [255, 255, 255];
        return parseHex(etHex.text);
    }

    function updateSwatch() {
        var rgb = currentRgb();
        try {
            var c = rgb ? [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1] : [1, 0.6, 0.6, 1];
            swatch.graphics.backgroundColor = swatch.graphics.newBrush(swatch.graphics.BrushType.SOLID_COLOR, c);
        } catch (e2) { }
    }

    rbBlack.onClick = function () { etHex.enabled = false; updateSwatch(); };
    rbWhite.onClick = function () { etHex.enabled = false; updateSwatch(); };
    rbCustom.onClick = function () { etHex.enabled = true; updateSwatch(); };
    etHex.onChanging = updateSwatch;
    updateSwatch();

    // --- buttons
    var gBtn = w.add("group");
    gBtn.alignment = "right";
    var btnCancel = gBtn.add("button", undefined, "Cancel", { name: "cancel" });
    var btnOk = gBtn.add("button", undefined, "Generate", { name: "ok" });

    btnOk.onClick = function () {
        if (txt.text.length == 0) { alert("Please enter some text or a URL."); return; }
        var s = parseFloat(etSize.text);
        if (isNaN(s) || s <= 0) { alert("Please enter a valid size in points."); return; }
        if (!currentRgb()) { alert("Invalid HEX colour. Use a format like #FF6600 or #F60."); return; }
        w.close(1);
    };

    if (w.show() != 1) return;

    try {
        var qr = qrEncode(toUtf8Bytes(txt.text), ddEcc.selection.index);
        drawQr(qr, parseFloat(etSize.text), currentRgb());
    } catch (err) {
        alert("QR Code Generator error:\n" + err.message);
    }
}

if (typeof app !== "undefined") main();
