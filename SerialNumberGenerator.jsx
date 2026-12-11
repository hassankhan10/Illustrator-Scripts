#target illustrator
// ==============================================================
//  Serial Number Generator PRO  -  Adobe Illustrator (ExtendScript)
// --------------------------------------------------------------
//  HOW TO USE
//  1. Build ONE design (ticket, label, voucher, tag...) and put the
//     placeholder  {#}  inside a text object where the serial goes.
//     (Or select a single plain text object - the whole text is replaced.)
//  2. Select the design (several objects are grouped automatically).
//  3. File > Scripts > Other Script...  and choose this file.
// ==============================================================

(function () {

    var PH = "{#}";

    // ---- PURE LOGIC START ------------------------------------
    function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }

    function padStr(s, len) {
        while (s.length < len) s = "0" + s;
        return s;
    }

    function toRoman(n) {
        var map = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
                   [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
        var r = "";
        for (var i = 0; i < map.length; i++) {
            while (n >= map[i][0]) { r += map[i][1]; n -= map[i][0]; }
        }
        return r;
    }

    // fmt: 0 = decimal, 1 = hexadecimal, 2 = roman
    function formatNumber(v, fmt, pad) {
        if (fmt === 2) return toRoman(v);
        if (fmt === 1) return padStr(v.toString(16).toUpperCase(), pad);
        return padStr(String(v), pad);
    }

    function parseSkip(str) {
        var out = { set: {}, ranges: [] };
        var parts = trim(str).split(/[\s,;]+/);
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            if (!p) continue;
            var m = p.match(/^(\d+)-(\d+)$/);
            if (m) {
                var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
                out.ranges.push([Math.min(a, b), Math.max(a, b)]);
            } else if (/^\d+$/.test(p)) {
                out.set[parseInt(p, 10)] = true;
            } else {
                return { error: "Skip list: use numbers like  4, 13, 100-110" };
            }
        }
        return out;
    }

    // A -> B ... Z -> AA -> AB ...
    function nextLetters(str) {
        var chars = str.split("");
        var i = chars.length - 1;
        while (i >= 0) {
            var c = chars[i];
            if (c === "Z") { chars[i] = "A"; i--; }
            else if (c === "z") { chars[i] = "a"; i--; }
            else { chars[i] = String.fromCharCode(c.charCodeAt(0) + 1); return chars.join(""); }
        }
        var lead = (str.charAt(0) >= "a" && str.charAt(0) <= "z") ? "a" : "A";
        return lead + chars.join("");
    }

    function letterGreater(a, b) {
        if (a.length !== b.length) return a.length > b.length;
        return a.toUpperCase() > b.toUpperCase();
    }

    // Returns { list: [strings] } or { error: "message" }
    function compute(s) {
        var start = parseInt(s.start, 10);
        var end = parseInt(s.end, 10);
        var step = parseInt(s.step, 10);
        var pad = parseInt(s.pad, 10);

        if (isNaN(start) || isNaN(end)) return { error: "Enter a Start No and an End No." };
        if (isNaN(step) || step < 1) return { error: "Step must be 1 or more." };
        if (isNaN(pad) || pad < 1) pad = 1;
        if (start < 0) return { error: "Start No cannot be negative." };
        if (end < start) return { error: "End No must be greater than or equal to Start No." };
        if (s.fmt === 2 && (start < 1 || end > 3999)) return { error: "Roman numerals support 1 to 3999." };
        if ((end - start) / step > 50000) return { error: "Range is too large (max 50,000 numbers)." };

        var skip = parseSkip(s.skipList);
        if (skip.error) return { error: skip.error };
        var digs = trim(s.skipDigits).replace(/[\s,;]/g, "").toUpperCase();

        var nums = [];
        for (var v = start; v <= end; v += step) {
            if (skip.set[v]) continue;
            var inRange = false;
            for (var r = 0; r < skip.ranges.length; r++) {
                if (v >= skip.ranges[r][0] && v <= skip.ranges[r][1]) { inRange = true; break; }
            }
            if (inRange) continue;
            if (digs) {
                var plain = formatNumber(v, s.fmt, 1).toUpperCase();
                var hit = false;
                for (var d = 0; d < digs.length; d++) {
                    if (plain.indexOf(digs.charAt(d)) > -1) { hit = true; break; }
                }
                if (hit) continue;
            }
            nums.push(formatNumber(v, s.fmt, pad));
        }
        if (nums.length === 0) return { error: "Every number in the range was skipped." };

        var letters = [null];
        if (s.useLetter) {
            var L = trim(s.letter);
            if (!/^[A-Za-z]+$/.test(L)) return { error: "Letters must be English letters (A-Z) only." };
            if (s.upper) L = L.toUpperCase();
            letters = [L];
            if (s.letterMode === 1) {
                var T = trim(s.letterTo);
                if (!/^[A-Za-z]+$/.test(T)) return { error: "The 'To' letters must be English letters (A-Z) only." };
                if (s.upper) T = T.toUpperCase();
                if (letterGreater(L, T)) return { error: "The 'To' letters must come after the 'From' letters." };
                var cur = L, guard = 0;
                while (cur.toUpperCase() !== T.toUpperCase() && guard < 2000) {
                    cur = nextLetters(cur);
                    letters.push(cur);
                    guard++;
                }
                if (cur.toUpperCase() !== T.toUpperCase()) return { error: "Letter range is too long." };
            }
        }

        if (letters.length * nums.length > 50000) return { error: "Too many serials (max 50,000)." };

        var list = [];
        for (var li = 0; li < letters.length; li++) {
            for (var ni = 0; ni < nums.length; ni++) {
                var core = nums[ni];
                var lt = letters[li];
                if (lt !== null) core = (s.letterPos === 0) ? (lt + s.sep + core) : (core + s.sep + lt);
                list.push(s.prefix + core + s.suffix);
            }
        }
        if (s.reverse) list.reverse();
        return { list: list };
    }

    function previewText(s) {
        var res = compute(s);
        if (res.error) return "Error: " + res.error;
        var l = res.list;
        var c = parseInt(s.copies, 10);
        if (isNaN(c) || c < 1) c = 1;
        var t = l.length + " serial(s)";
        if (c > 1) t += " x " + c + " copies = " + (l.length * c) + " items";
        t += "\nPreview:   " + l[0];
        if (l.length > 1) t += "   |   " + l[1];
        if (l.length === 3) t += "   |   " + l[2];
        if (l.length > 3) t += "   |   ...   |   " + l[l.length - 1];
        return t;
    }
    // ---- PURE LOGIC END --------------------------------------

    // ---------------- Document / selection checks ----------------
    if (app.documents.length === 0) {
        alert("Please open a document first.");
        return;
    }
    var doc = app.activeDocument;

    function collectFrames(item, arr) {
        if (item.typename === "TextFrame") {
            arr.push(item);
        } else if (item.typename === "GroupItem") {
            for (var i = 0; i < item.pageItems.length; i++) collectFrames(item.pageItems[i], arr);
        }
    }

    var sel = [];
    for (var si = 0; si < doc.selection.length; si++) sel.push(doc.selection[si]);
    if (sel.length === 0) {
        alert("Please select your design first (use the Selection tool).\n\n" +
              "Put the placeholder  " + PH + "  inside a text object where the serial number should go.");
        return;
    }

    var frames = [];
    for (var fi = 0; fi < sel.length; fi++) collectFrames(sel[fi], frames);
    var hasPH = false;
    for (var hi = 0; hi < frames.length; hi++) {
        if (frames[hi].contents.indexOf(PH) > -1) { hasPH = true; break; }
    }
    var wholeText = false;
    if (!hasPH) {
        if (sel.length === 1 && sel[0].typename === "TextFrame") {
            wholeText = true;
        } else {
            alert("No  " + PH + "  placeholder found in the selection.\n\n" +
                  "Type  " + PH + "  into the text object where the serial number should appear, then select the design again.");
            return;
        }
    }

    // ---------------- Remember last settings ----------------
    var settingsFile = new File(Folder.userData + "/SerialNumberGenerator_settings.txt");

    var D = {
        start: "1", end: "10", step: "1", pad: "1", fmt: 0,
        skipList: "", skipDigits: "",
        prefix: "", suffix: "",
        useLetter: false, letterMode: 0, letter: "A", letterTo: "C", sep: "", letterPos: 0, upper: true,
        cols: "1", gapX: "10", gapY: "10", dir: 0,
        copies: "1", reverse: false, artboards: false, abPerRow: "0",
        newLayer: false, layerName: "Serial Numbers", keepTpl: false
    };

    function loadSettings() {
        var cfg = {}, k;
        for (k in D) { if (D.hasOwnProperty(k)) cfg[k] = D[k]; }
        try {
            if (settingsFile.exists) {
                settingsFile.encoding = "UTF-8";
                settingsFile.open("r");
                while (!settingsFile.eof) {
                    var line = settingsFile.readln();
                    var p = line.indexOf("=");
                    if (p > 0) {
                        var key = line.substring(0, p);
                        var val = decodeURIComponent(line.substring(p + 1));
                        if (D.hasOwnProperty(key)) {
                            if (typeof D[key] === "boolean") cfg[key] = (val === "true");
                            else if (typeof D[key] === "number") { var n = parseInt(val, 10); if (!isNaN(n)) cfg[key] = n; }
                            else cfg[key] = val;
                        }
                    }
                }
                settingsFile.close();
            }
        } catch (e) { }
        return cfg;
    }

    function saveSettings(s) {
        try {
            settingsFile.encoding = "UTF-8";
            settingsFile.open("w");
            for (var k in s) {
                if (s.hasOwnProperty(k)) settingsFile.writeln(k + "=" + encodeURIComponent(String(s[k])));
            }
            settingsFile.close();
        } catch (e) { }
    }

    var cfg = loadSettings();

    // ---------------- Dialog ----------------
    var dlg = new Window("dialog", "Serial Number Generator PRO", undefined, { resizeable: true });
    dlg.orientation = "column";
    dlg.alignChildren = "fill";
    dlg.spacing = 6;
    dlg.margins = 12;

    // two columns keep the dialog short enough for small screens
    var cols2 = dlg.add("group");
    cols2.orientation = "row";
    cols2.alignChildren = ["fill", "top"];
    cols2.spacing = 10;
    var colL = cols2.add("group");
    colL.orientation = "column";
    colL.alignChildren = "fill";
    colL.alignment = ["fill", "top"];
    colL.spacing = 6;
    var colR = cols2.add("group");
    colR.orientation = "column";
    colR.alignChildren = "fill";
    colR.alignment = ["fill", "top"];
    colR.spacing = 6;

    // --- Numbers ---
    var pNum = colL.add("panel", undefined, "Numbers");
    pNum.orientation = "column";
    pNum.alignChildren = "left";
    pNum.margins = [10, 14, 10, 8];

    var g1 = pNum.add("group");
    g1.add("statictext", undefined, "Start No:");
    var eStart = g1.add("edittext", undefined, cfg.start); eStart.characters = 7;
    g1.add("statictext", undefined, "End No:");
    var eEnd = g1.add("edittext", undefined, cfg.end); eEnd.characters = 7;
    g1.add("statictext", undefined, "Step:");
    var eStep = g1.add("edittext", undefined, cfg.step); eStep.characters = 4;
    g1.add("statictext", undefined, "Digits:");
    var ePad = g1.add("edittext", undefined, cfg.pad); ePad.characters = 3;
    ePad.helpTip = "Minimum digits. 4 gives 0001, 0002 ... (1 = no leading zeros)";

    var g2 = pNum.add("group");
    g2.add("statictext", undefined, "Format:");
    var ddFmt = g2.add("dropdownlist", undefined, ["Decimal (1, 2, 3)", "Hexadecimal (9, A, FF)", "Roman (I, II, III)"]);
    ddFmt.selection = cfg.fmt;
    ddFmt.helpTip = "Type Start/End as normal numbers; they are displayed in the chosen format.";

    var g3 = pNum.add("group");
    g3.add("statictext", undefined, "Skip numbers:");
    var eSkip = g3.add("edittext", undefined, cfg.skipList); eSkip.characters = 22;
    eSkip.helpTip = "Example:  4, 13, 100-110";
    var g4 = pNum.add("group");
    g4.add("statictext", undefined, "Skip numbers containing:");
    var eSkipDig = g4.add("edittext", undefined, cfg.skipDigits); eSkipDig.characters = 8;
    eSkipDig.helpTip = "Example:  4   (skips 4, 14, 40-49, 104 ...)";

    // --- Fixed text ---
    var pTxt = colL.add("panel", undefined, "Fixed Text Around the Number (optional)");
    pTxt.orientation = "row";
    pTxt.margins = [10, 14, 10, 8];
    pTxt.add("statictext", undefined, "Prefix:");
    var ePrefix = pTxt.add("edittext", undefined, cfg.prefix); ePrefix.characters = 14;
    pTxt.add("statictext", undefined, "Suffix:");
    var eSuffix = pTxt.add("edittext", undefined, cfg.suffix); eSuffix.characters = 14;

    // --- Letters ---
    var pLet = colL.add("panel", undefined, "English Letters (optional)");
    pLet.orientation = "column";
    pLet.alignChildren = "left";
    pLet.margins = [10, 14, 10, 8];

    var cLetter = pLet.add("checkbox", undefined, "Add English letter(s)");
    cLetter.value = cfg.useLetter;

    var gl1 = pLet.add("group");
    gl1.add("statictext", undefined, "Mode:");
    var ddLetMode = gl1.add("dropdownlist", undefined, ["Fixed letter(s)", "Series: repeat the range for each letter"]);
    ddLetMode.selection = cfg.letterMode;

    var gl2 = pLet.add("group");
    gl2.add("statictext", undefined, "Letter(s) / From:");
    var eLetter = gl2.add("edittext", undefined, cfg.letter); eLetter.characters = 6;
    gl2.add("statictext", undefined, "To:");
    var eLetterTo = gl2.add("edittext", undefined, cfg.letterTo); eLetterTo.characters = 6;
    gl2.add("statictext", undefined, "Separator:");
    var eSep = gl2.add("edittext", undefined, cfg.sep); eSep.characters = 4;

    var gl3 = pLet.add("group");
    var rPrefix = gl3.add("radiobutton", undefined, "Before number (A0001)");
    var rSuffix = gl3.add("radiobutton", undefined, "After number (0001A)");
    rPrefix.value = (cfg.letterPos === 0);
    rSuffix.value = (cfg.letterPos === 1);
    var cUpper = pLet.add("checkbox", undefined, "UPPERCASE");
    cUpper.value = cfg.upper;

    // --- Layout ---
    var pLay = colR.add("panel", undefined, "Layout & Output (points)");
    pLay.orientation = "column";
    pLay.alignChildren = "left";
    pLay.margins = [10, 14, 10, 8];

    var gy1 = pLay.add("group");
    gy1.add("statictext", undefined, "Columns:");
    var eCols = gy1.add("edittext", undefined, cfg.cols); eCols.characters = 4;
    gy1.add("statictext", undefined, "Gap X:");
    var eGapX = gy1.add("edittext", undefined, cfg.gapX); eGapX.characters = 5;
    gy1.add("statictext", undefined, "Gap Y:");
    var eGapY = gy1.add("edittext", undefined, cfg.gapY); eGapY.characters = 5;
    var gy1b = pLay.add("group");
    gy1b.add("statictext", undefined, "Fill:");
    var ddDir = gy1b.add("dropdownlist", undefined, ["Left to right, then down", "Top to bottom, then across"]);
    ddDir.selection = cfg.dir;

    var gy2 = pLay.add("group");
    gy2.add("statictext", undefined, "Copies per number:");
    var eCopies = gy2.add("edittext", undefined, cfg.copies); eCopies.characters = 4;
    var cRev = gy2.add("checkbox", undefined, "Reverse order");
    cRev.value = cfg.reverse;

    var cAb = pLay.add("checkbox", undefined, "Each serial on its own artboard");
    cAb.value = cfg.artboards;
    cAb.helpTip = "Gap X / Gap Y become the space between artboards.";

    var gAb = pLay.add("group");
    gAb.add("statictext", undefined, "Artboards per row:");
    var eAbRow = gAb.add("edittext", undefined, cfg.abPerRow); eAbRow.characters = 4;
    eAbRow.helpTip = "Example: 5 puts 5 artboards in each row, then starts a new row below. 0 = automatic.";
    gAb.add("statictext", undefined, "(0 = automatic)");

    var gy3 = pLay.add("group");
    var cLayer = gy3.add("checkbox", undefined, "Place in a new layer named:");
    cLayer.value = cfg.newLayer;
    var eLayerName = gy3.add("edittext", undefined, cfg.layerName); eLayerName.characters = 16;

    var cKeep = pLay.add("checkbox", undefined, "Keep the original template (hidden)");
    cKeep.value = cfg.keepTpl;

    // --- Preview ---
    var pPrev = colR.add("panel", undefined, "Live Preview");
    pPrev.margins = [10, 14, 10, 8];
    var stPrev = pPrev.add("statictext", undefined, "", { multiline: true });
    stPrev.preferredSize = [320, 48];

    // --- Buttons ---
    var gBtn = dlg.add("group");
    gBtn.alignment = "right";
    gBtn.add("button", undefined, "Cancel", { name: "cancel" });
    var btnOk = gBtn.add("button", undefined, "Generate", { name: "ok" });

    function readUI() {
        return {
            start: eStart.text, end: eEnd.text, step: eStep.text, pad: ePad.text,
            fmt: ddFmt.selection ? ddFmt.selection.index : 0,
            skipList: eSkip.text, skipDigits: eSkipDig.text,
            prefix: ePrefix.text, suffix: eSuffix.text,
            useLetter: cLetter.value,
            letterMode: ddLetMode.selection ? ddLetMode.selection.index : 0,
            letter: eLetter.text, letterTo: eLetterTo.text, sep: eSep.text,
            letterPos: rSuffix.value ? 1 : 0, upper: cUpper.value,
            cols: eCols.text, gapX: eGapX.text, gapY: eGapY.text,
            dir: ddDir.selection ? ddDir.selection.index : 0,
            copies: eCopies.text, reverse: cRev.value, artboards: cAb.value, abPerRow: eAbRow.text,
            newLayer: cLayer.value, layerName: eLayerName.text, keepTpl: cKeep.value
        };
    }

    function updateEnable() {
        var on = cLetter.value;
        var series = on && ddLetMode.selection && ddLetMode.selection.index === 1;
        ddLetMode.enabled = on;
        eLetter.enabled = on;
        eLetterTo.enabled = series;
        eSep.enabled = on;
        rPrefix.enabled = on;
        rSuffix.enabled = on;
        cUpper.enabled = on;
        eCols.enabled = !cAb.value;
        eAbRow.enabled = cAb.value;
        ddDir.enabled = !cAb.value;
        eLayerName.enabled = cLayer.value;
    }

    function refresh() {
        try {
            updateEnable();
            stPrev.text = previewText(readUI());
        } catch (e) { }
    }

    var edits = [eStart, eEnd, eStep, ePad, eSkip, eSkipDig, ePrefix, eSuffix, eLetter, eLetterTo, eSep,
                 eCols, eGapX, eGapY, eCopies, eLayerName, eAbRow];
    for (var ei = 0; ei < edits.length; ei++) edits[ei].onChanging = refresh;
    ddFmt.onChange = refresh;
    ddLetMode.onChange = refresh;
    ddDir.onChange = refresh;
    var clicks = [cLetter, rPrefix, rSuffix, cUpper, cRev, cAb, cLayer, cKeep];
    for (var ci = 0; ci < clicks.length; ci++) clicks[ci].onClick = refresh;

    // ---- make the dialog stretchable ----
    var stretchRows = [g3, g4, pTxt, gl2, gy3, gy1];
    for (var sr = 0; sr < stretchRows.length; sr++) stretchRows[sr].alignment = ["fill", "top"];
    var stretchFields = [eSkip, eSkipDig, ePrefix, eSuffix, eLayerName];
    for (var sf = 0; sf < stretchFields.length; sf++) stretchFields[sf].alignment = ["fill", "center"];
    pPrev.alignment = ["fill", "fill"];
    pPrev.alignChildren = ["fill", "fill"];
    stPrev.alignment = ["fill", "fill"];
    stPrev.preferredSize = [320, 48];
    gBtn.alignment = ["right", "bottom"];

    dlg.onResizing = dlg.onResize = function () { this.layout.resize(); };
    dlg.onShow = function () {
        try { dlg.minimumSize = [dlg.size.width, dlg.size.height]; } catch (eMin) { }
    };

    refresh();
    eStart.active = true;

    if (dlg.show() !== 1) return;

    // ---------------- Read & validate ----------------
    var S = readUI();
    saveSettings(S);

    var res = compute(S);
    if (res.error) { alert(res.error); return; }
    var list = res.list;

    var copies = parseInt(S.copies, 10);
    if (isNaN(copies) || copies < 1) copies = 1;
    var cols = parseInt(S.cols, 10);
    if (isNaN(cols) || cols < 1) cols = 1;
    var gapX = parseFloat(S.gapX); if (isNaN(gapX)) gapX = 0;
    var gapY = parseFloat(S.gapY); if (isNaN(gapY)) gapY = 0;

    var total = list.length * copies;
    if (total > 1000 && !confirm("You are about to create " + total + " objects. Continue?")) return;
    if (S.artboards && (doc.artboards.length + total - 1) > 1000) {
        alert("Illustrator allows a maximum of 1000 artboards. This job needs " +
              (doc.artboards.length + total - 1) + ".");
        return;
    }

    // ---------------- Helpers for generation ----------------
    function replacePlaceholder(tf, text) {
        var guard = 0;
        while (tf.contents.indexOf(PH) > -1 && guard < 20) {
            guard++;
            var idx = tf.contents.indexOf(PH);
            try {
                // keeps the formatting of the placeholder characters
                tf.characters[idx + 2].remove();
                tf.characters[idx + 1].remove();
                tf.characters[idx].contents = text;
            } catch (e) {
                tf.contents = tf.contents.split(PH).join(text);
                break;
            }
        }
    }

    function applySerial(item, text) {
        if (wholeText) {
            item.contents = text;
        } else {
            var fr = [];
            collectFrames(item, fr);
            for (var i = 0; i < fr.length; i++) replacePlaceholder(fr[i], text);
        }
    }

    function findArtboard(item) {
        var b = item.geometricBounds;
        var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        for (var i = 0; i < doc.artboards.length; i++) {
            var r = doc.artboards[i].artboardRect;
            if (cx >= Math.min(r[0], r[2]) && cx <= Math.max(r[0], r[2]) &&
                cy >= Math.min(r[1], r[3]) && cy <= Math.max(r[1], r[3])) return i;
        }
        return doc.artboards.getActiveArtboardIndex();
    }

    // ---------------- Generate ----------------
    try {
        // Template (group several selected objects)
        var tpl;
        if (sel.length === 1) {
            tpl = sel[0];
        } else {
            tpl = doc.groupItems.add();
            for (var gi = 0; gi < sel.length; gi++) sel[gi].move(tpl, ElementPlacement.PLACEATEND);
        }

        var w = tpl.width, h = tpl.height;

        var outLayer = null;
        if (S.newLayer) {
            outLayer = doc.layers.add();
            outLayer.name = trim(S.layerName) || "Serial Numbers";
        }

        var srcIdx = 0, srcRect = null, abW = 0, abH = 0, dirSign = -1;
        var perRow = 1, xBase = 0, yBaseDown = 0, multiAb = false;
        if (S.artboards) {
            srcIdx = findArtboard(tpl);
            srcRect = doc.artboards[srcIdx].artboardRect;
            abW = Math.abs(srcRect[2] - srcRect[0]);
            abH = Math.abs(srcRect[1] - srcRect[3]);
            // which way is "down" in artboardRect numbers? (top > bottom means y-up)
            dirSign = (srcRect[1] > srcRect[3]) ? -1 : 1;
            multiAb = doc.artboards.length > 1;

            // keep the grid square-ish and inside Illustrator's canvas (16383 pt)
            var nGrid = multiAb ? (total - 1) : total;
            var userRow = parseInt(S.abPerRow, 10);
            if (!isNaN(userRow) && userRow >= 1) {
                perRow = userRow;
                if (perRow * (abW + gapX) > 16000) {
                    if (outLayer) { try { outLayer.remove(); } catch (eL) { } }
                    alert(perRow + " artboards per row will not fit on Illustrator's canvas (16383 pt wide). " +
                          "Use at most " + Math.max(1, Math.floor(16000 / (abW + gapX))) + " per row, or a smaller gap.");
                    return;
                }
            } else {
                perRow = Math.min(Math.ceil(Math.sqrt(nGrid)), Math.floor(6000 / (abW + gapX)));
            }
            if (perRow < 1) perRow = 1;

            if (multiAb) {
                // other artboards exist: start the new grid below all of them
                var minLeft = 1e9, lowest = null;
                for (var ai = 0; ai < doc.artboards.length; ai++) {
                    var rr = doc.artboards[ai].artboardRect;
                    minLeft = Math.min(minLeft, Math.min(rr[0], rr[2]));
                    var bot = (dirSign === -1) ? Math.min(rr[1], rr[3]) : Math.max(rr[1], rr[3]);
                    if (lowest === null) lowest = bot;
                    else lowest = (dirSign === -1) ? Math.min(lowest, bot) : Math.max(lowest, bot);
                }
                xBase = minLeft - Math.min(srcRect[0], srcRect[2]);
                yBaseDown = (lowest - srcRect[1]) * dirSign + gapY;
            }
        }

        var rows = Math.ceil(total / cols);
        var k = 0;

        for (var i = 0; i < list.length; i++) {
            for (var c = 0; c < copies; c++) {
                var dup = outLayer ? tpl.duplicate(outLayer, ElementPlacement.PLACEATEND) : tpl.duplicate();
                applySerial(dup, list[i]);

                var abName = (list[i] + (copies > 1 ? "_" + (c + 1) : "")).replace(/[\\\/:*?"<>|]/g, "_");

                if (S.artboards) {
                    if (k === 0 && !multiAb) {
                        try { doc.artboards[srcIdx].name = abName; } catch (e1) { }
                    } else if (k === 0) {
                        try { doc.artboards[srcIdx].name = abName; } catch (e1b) { }
                    } else {
                        var j = multiAb ? (k - 1) : k;
                        var gcol = j % perRow, grow = Math.floor(j / perRow);
                        var offX = (multiAb ? xBase : 0) + gcol * (abW + gapX);
                        var offDown = (multiAb ? yBaseDown : 0) + grow * (abH + gapY);
                        var nab = null;
                        try {
                            nab = doc.artboards.add([srcRect[0] + offX,
                                                     srcRect[1] + dirSign * offDown,
                                                     srcRect[2] + offX,
                                                     srcRect[3] + dirSign * offDown]);
                        } catch (eAdd) {
                            try { dup.remove(); } catch (eRm) { }
                            throw new Error("Illustrator could not add artboard number " + (k + 1) +
                                " (it would fall outside the canvas, max 16383 pt wide/tall). " +
                                (k) + " artboard(s) were created. Try fewer serials, a smaller gap, or a smaller artboard.");
                        }
                        dup.translate(offX, -offDown);
                        try { nab.name = abName; } catch (e2) { }
                    }
                } else {
                    var col, row;
                    if (S.dir === 0) { col = k % cols; row = Math.floor(k / cols); }
                    else { col = Math.floor(k / rows); row = k % rows; }
                    if (col !== 0 || row !== 0) dup.translate(col * (w + gapX), -row * (h + gapY));
                }
                k++;
            }
        }

        if (S.keepTpl) tpl.hidden = true;
        else tpl.remove();

        doc.selection = null;
        app.redraw();
        alert("Done!  " + total + " item(s) created.\n" + list[0] + "  ...  " + list[list.length - 1]);
    } catch (err) {
        alert("Error: " + err.message + (err.line ? "  (line " + err.line + ")" : ""));
    }
})();
