#target illustrator
/*
 * Sheet Layout, Front/Back & Crop Marks  (Adobe Illustrator ExtendScript)  - v10
 * ---------------------------------------------------------------------------
 * Step-and-repeat ANY artwork (business cards, labels, tickets, stickers, tags,
 * coupons ...) on ANY sheet size (A4 default) for quick printing.
 *
 * MARGINS and GAP BETWEEN DESIGNS each have two modes:
 *
 *   AUTO    - the script decides. It keeps a safe minimum margin (5 mm, or
 *             enough room for the crop marks if they are on), fits as many
 *             designs as possible, then spreads the leftover space EVENLY.
 *             Left = Right and Top = Bottom, so the back side lines up.
 *   CUSTOM  - you type the exact Top / Bottom / Left / Right margins and the
 *             horizontal / vertical gap.
 *
 * ARTWORK SOURCES (separately for FRONT and BACK)
 *   - Selected artwork in the open document
 *   - An artboard of the open document (e.g. artboard 1 = front, 2 = back)
 *   - A FILE FROM YOUR PC: .ai .pdf .svg .eps (stay editable vector)
 *                          .png .jpg .tif .psd .bmp .gif (placed + embedded)
 *     For .ai: type the artboard number. For .pdf: type the page number.
 *   - A placeholder box (for testing the layout)
 *
 * SIDES & ARTBOARDS
 *   - Front only / Back only / Front + Back. One artboard per side.
 *   - Copies that do not fit on one sheet continue on EXTRA ARTBOARDS
 *     (Front 1, Back 1, Front 2, Back 2 ...), in a row or in a column.
 *   - Every sheet uses the same margins and gaps, so positions never change.
 *
 * CLIPPING (works for ANY design, not only business cards)
 *   - Every item is clipped to its item size, so anything that sticks out of the
 *     design area is hidden and items never overlap each other.
 *   - Item size = AUTO (artboard of the design / size of the file) or CUSTOM
 *     (type any width x height; the design is cropped to that size from its
 *     top-left corner).
 *   - The back side always uses exactly the same item size and the same cell
 *     positions as the front, so it can never go outside the artboard.
 *
 * BACK PAGE FLIP (double-sided printing)
 *   - No flip / Flip horizontally / Flip vertically / Flip both.
 *     Only the POSITIONS of the cards are flipped. The artwork stays upright.
 *
 * CROP MARKS
 *   - Checkbox to switch them on/off (and optionally on the back page too).
 *
 * All settings are remembered between runs.
 * A NEW document is created with the artboards you asked for.
 */

(function () {

    // ---------------------------------------------------------------- constants
    var UNITS = [
        { name: "mm", f: 72 / 25.4 },
        { name: "cm", f: 72 / 2.54 },
        { name: "in", f: 72 },
        { name: "pt", f: 1 }
    ];

    var PRESETS = [   // millimetres, portrait
        { name: "A3", w: 297, h: 420 },
        { name: "A4", w: 210, h: 297 },
        { name: "A5", w: 148, h: 210 },
        { name: "A6", w: 105, h: 148 },
        { name: "Letter", w: 215.9, h: 279.4 },
        { name: "Legal", w: 215.9, h: 355.6 },
        { name: "Tabloid", w: 279.4, h: 431.8 },
        { name: "Custom", w: 210, h: 297 }
    ];

    var MM_TO_PT = 72 / 25.4;
    var AUTO_MIN_MARGIN = 5 * MM_TO_PT;   // safe minimum margin used in AUTO mode
    var RASTER_EXT = { jpg: 1, jpeg: 1, png: 1, tif: 1, tiff: 1, bmp: 1, gif: 1, psd: 1 };

    // ---------------------------------------------------------------- settings (persist between runs)
    var settingsFile = new File(Folder.userData + "/SheetLayout_CropMarks_v4_settings.txt");

    function loadSettings() {
        var o = {};
        try {
            if (settingsFile.exists) {
                settingsFile.encoding = "UTF-8";
                settingsFile.open("r");
                var txt = settingsFile.read();
                settingsFile.close();
                var lines = txt.split("\n");
                for (var i = 0; i < lines.length; i++) {
                    var ln = lines[i].replace(/\r/g, "");
                    var p = ln.indexOf("=");
                    if (p > 0) o[ln.substring(0, p)] = ln.substring(p + 1);
                }
            }
        } catch (e) { }
        return o;
    }

    function saveSettings(o) {
        try {
            settingsFile.encoding = "UTF-8";
            settingsFile.open("w");
            for (var k in o) {
                if (o.hasOwnProperty(k)) settingsFile.writeln(k + "=" + o[k]);
            }
            settingsFile.close();
        } catch (e) { }
    }

    var saved = loadSettings();
    function S(key, def) { return (saved[key] !== undefined) ? saved[key] : String(def); }

    // ---------------------------------------------------------------- helpers
    function fmt(v) { return String(Math.round(v * 1000) / 1000); }

    function num(edit) {
        var v = parseFloat(String(edit.text).replace(",", "."));
        return isNaN(v) ? NaN : v;
    }

    // label + edit box added to an existing (row) group
    function inl(parent, label, val, chars) {
        parent.add("statictext", undefined, label);
        var e = parent.add("edittext", undefined, String(val));
        e.characters = chars || 6;
        return e;
    }

    function row(parent) {
        var g = parent.add("group");
        g.orientation = "row";
        g.alignChildren = "center";
        return g;
    }

    function unionBounds(items) {
        var u = null;
        for (var i = 0; i < items.length; i++) {
            var b = items[i].visibleBounds;
            if (!u) { u = [b[0], b[1], b[2], b[3]]; }
            else {
                if (b[0] < u[0]) u[0] = b[0];
                if (b[1] > u[1]) u[1] = b[1];
                if (b[2] > u[2]) u[2] = b[2];
                if (b[3] < u[3]) u[3] = b[3];
            }
        }
        return u;
    }

    // ---------------------------------------------------------------- current document / selection
    var origDoc = (app.documents.length > 0) ? app.activeDocument : null;
    var selItems = [], selBounds = null;
    if (origDoc) {
        var sel0 = origDoc.selection;
        if (sel0 && typeof sel0 !== "string" && sel0.length > 0) {
            for (var si = 0; si < sel0.length; si++) selItems.push(sel0[si]);
            selBounds = unionBounds(selItems);
        }
    }
    var hasSel = selItems.length > 0;

    // Artboard that holds the selection. Used as the card size so bleed, strokes or
    // oversized backgrounds do not make the card "bigger" and reduce the count per sheet.
    var selABRect = null;
    if (hasSel) {
        try {
            var bestA = 0;
            for (var ai = 0; ai < origDoc.artboards.length; ai++) {
                var ar = origDoc.artboards[ai].artboardRect;   // [left, top, right, bottom]
                var aw = ar[2] - ar[0], ah = ar[1] - ar[3];
                var iw0 = Math.min(ar[2], selBounds[2]) - Math.max(ar[0], selBounds[0]);
                var ih0 = Math.min(ar[1], selBounds[1]) - Math.max(ar[3], selBounds[3]);
                if (iw0 >= 0.6 * aw && ih0 >= 0.6 * ah && iw0 * ih0 > bestA) {
                    bestA = iw0 * ih0;
                    selABRect = [ar[0], ar[1], ar[2], ar[3]];
                }
            }
        } catch (eAB) { }
    }

    // ---------------------------------------------------------------- dialog (landscape: 3 columns side by side)
    var dlg = new Window("dialog", "Sheet Layout - Front / Back & Crop Marks");
    dlg.orientation = "column";
    dlg.alignChildren = "fill";
    dlg.spacing = 6;
    dlg.margins = 12;

    var main = dlg.add("group");
    main.orientation = "row";
    main.alignChildren = "top";
    main.spacing = 10;

    function makeCol() {
        var c = main.add("group");
        c.orientation = "column";
        c.alignChildren = "fill";
        c.alignment = "top";
        c.spacing = 6;
        return c;
    }
    var col1 = makeCol();
    var col2 = makeCol();
    var col3 = makeCol();

    function panelV(parent, title) {
        var p = parent.add("panel", undefined, title);
        p.orientation = "column";
        p.alignChildren = "left";
        p.spacing = 4;
        p.margins = [10, 14, 10, 8];
        return p;
    }

    // ================= COLUMN 1 : Sheet, Sides, Item =================
    var pSheet = panelV(col1, "Sheet");
    var r1 = row(pSheet);
    r1.add("statictext", undefined, "Units");
    var ddUnit = r1.add("dropdownlist", undefined, ["mm", "cm", "in", "pt"]);
    r1.add("statictext", undefined, "  Size");
    var presetNames = [];
    for (var pi = 0; pi < PRESETS.length; pi++) presetNames.push(PRESETS[pi].name);
    var ddPreset = r1.add("dropdownlist", undefined, presetNames);
    var r2 = row(pSheet);
    var rbPortrait = r2.add("radiobutton", undefined, "Portrait");
    var rbLandscape = r2.add("radiobutton", undefined, "Landscape");
    var r2b = row(pSheet);
    var pageW = inl(r2b, "Width", "210", 6);
    var pageH = inl(r2b, "  Height", "297", 6);

    var pSides = panelV(col1, "Sides & artboards");
    var rs = row(pSides);
    var rbSideFront = rs.add("radiobutton", undefined, "Front only");
    var rbSideBack = rs.add("radiobutton", undefined, "Back only");
    var rbSideBoth = rs.add("radiobutton", undefined, "Front + Back");
    var ddArr = pSides.add("dropdownlist", undefined, ["Artboards in a row (left to right)", "Artboards in a column (top to bottom)"]);
    ddArr.preferredSize.width = 300;

    var pItem = panelV(col1, "Item size & count");
    var rSz = row(pItem);
    var rbSizeAuto = rSz.add("radiobutton", undefined, "Auto (from the design)");
    var rbSizeCustom = rSz.add("radiobutton", undefined, "Custom size");
    rbSizeAuto.helpTip = "Item size = artboard of the design (or the size of the placed file / selection).";
    rbSizeCustom.helpTip = "Type any width and height. The design is cropped to this size from its top-left corner.";
    var r3 = row(pItem);
    var itemW = inl(r3, "Width", "90", 6);
    var itemH = inl(r3, "  Height", "55", 6);
    var r3b = row(pItem);
    var copies = inl(r3b, "Copies (0 = fill sheet)", "0", 4);
    var chkOverride = pItem.add("checkbox", undefined, "Resize design to the custom size (stretch)");
    chkOverride.helpTip = "Scales the design to the typed size instead of cropping it.";
    var chkExtra = pItem.add("checkbox", undefined, "Extra artboards when copies exceed one sheet");
    chkExtra.helpTip = "If you ask for more copies than fit on one sheet, more artboards are added.";
    var chkSelAB = pItem.add("checkbox", undefined, "Selected artwork: use its artboard size");
    chkSelAB.helpTip = "Auto size = the artboard the selection sits on, so bleed does not reduce the count.";
    var chkClip = pItem.add("checkbox", undefined, "Clip to item size (hide parts outside)");
    chkClip.helpTip = "Anything outside the item size is hidden, so items never overlap each other.";

    // ================= COLUMN 2 : Front, Back, Back alignment =================
    var flt;
    if ($.os.indexOf("Windows") >= 0) {
        flt = "Artwork:*.ai;*.pdf;*.svg;*.eps;*.png;*.jpg;*.jpeg;*.tif;*.tiff;*.psd;*.bmp;*.gif";
    } else {
        flt = function (f) {
            return (f instanceof Folder) || /\.(ai|pdf|svg|eps|png|jpe?g|tiff?|psd|bmp|gif)$/i.test(f.name);
        };
    }

    function buildSrc(parent, title, withNone) {
        var p = panelV(parent, title);
        var labels = ["Selected artwork (open document)",
            "Artboard of the open document",
            "File from PC (ai, pdf, svg, eps, png, jpg)",
            "Placeholder box"];
        var types = [0, 1, 2, 3];
        if (withNone) {
            labels.unshift("None - front side only");
            types.unshift(-1);
        }
        var dd = p.add("dropdownlist", undefined, labels);
        dd.preferredSize.width = 320;
        var g = row(p);
        var ef = g.add("edittext", undefined, "");
        ef.characters = 20;
        var bb = g.add("button", undefined, "Browse...");
        var ei = inl(g, "No.", "1", 3);
        ei.helpTip = "Artboard number (ai / open document) or page number (pdf)";
        var o = { dd: dd, ef: ef, ei: ei, types: types, panel: p };
        o.refresh = function () {
            var t = types[dd.selection.index];
            ef.enabled = bb.enabled = (t === 2);
            ei.enabled = (t === 1 || t === 2);
        };
        dd.onChange = o.refresh;
        bb.onClick = function () {
            var f = File.openDialog("Choose the artwork file", flt);
            if (f) ef.text = f.fsName;
        };
        o.setType = function (t) {
            var idx = 0;
            for (var i = 0; i < types.length; i++) if (types[i] === t) idx = i;
            dd.selection = idx;
            o.refresh();
        };
        return o;
    }

    var srcFront = buildSrc(col2, "FRONT artwork", false);
    var srcBack = buildSrc(col2, "BACK artwork", false);

    var pDup = panelV(col2, "Back page flip (double-sided printing)");
    var ddFlip = pDup.add("dropdownlist", undefined, [
        "No flip - same positions as front",
        "Flip horizontally (long-edge duplex, A4 portrait)",
        "Flip vertically (short-edge duplex)",
        "Flip both (rotate 180 degrees)"]);
    ddFlip.preferredSize.width = 320;
    ddFlip.helpTip = "Flips the card POSITIONS on the back sheet. The artwork itself stays upright.";

    // ================= COLUMN 3 : Margins, Gap, Crop marks =================
    var pMar = panelV(col3, "Margins");
    var gMm = row(pMar);
    var rbMarAuto = gMm.add("radiobutton", undefined, "Auto");
    var rbMarCustom = gMm.add("radiobutton", undefined, "Custom");
    rbMarAuto.helpTip = "Min. 5 mm (or room for crop marks); equal left/right and top/bottom";
    var gMc1 = row(pMar);
    var mTop = inl(gMc1, "Top", "10", 5);
    var mBottom = inl(gMc1, "  Bottom", "10", 5);
    var gMc2 = row(pMar);
    var mLeft = inl(gMc2, "Left", "10", 5);
    var mRight = inl(gMc2, "  Right", "10", 5);
    var ddAlign = pMar.add("dropdownlist", undefined, ["Centre inside margins", "Anchor to top-left margins"]);
    ddAlign.preferredSize.width = 250;

    var pGap = panelV(col3, "Gap between designs");
    var gGm = row(pGap);
    var rbGapAuto = gGm.add("radiobutton", undefined, "Auto");
    var rbGapCustom = gGm.add("radiobutton", undefined, "Custom");
    rbGapAuto.helpTip = "Leftover space is shared equally between designs";
    var gGc = row(pGap);
    var gapX = inl(gGc, "Horizontal", "0", 5);
    var gapY = inl(gGc, "  Vertical", "0", 5);

    var pMarks = panelV(col3, "Cutting / crop marks");
    var chkMarks = pMarks.add("checkbox", undefined, "Add cutting marks");
    var chkBackMarks = pMarks.add("checkbox", undefined, "Also on the back page");
    var r5 = row(pMarks);
    var markLen = inl(r5, "Length", "5", 4);
    var markOff = inl(r5, " Offset", "1", 4);
    var markWt = inl(r5, " Stroke (pt)", "0.25", 4);

    // ----- Buttons (bottom right)
    var gBtn = dlg.add("group");
    gBtn.alignment = "right";
    gBtn.add("button", undefined, "Create Layout", { name: "ok" });
    gBtn.add("button", undefined, "Cancel", { name: "cancel" });

    // ---------------------------------------------------------------- apply saved / default values
    var numericFields = [pageW, pageH, itemW, itemH, mTop, mBottom, mLeft, mRight, gapX, gapY, markLen, markOff];
    var unitIdx = parseInt(S("unit", 0), 10);
    if (isNaN(unitIdx) || unitIdx < 0 || unitIdx > 3) unitIdx = 0;
    var lastUnitF = UNITS[unitIdx].f;       // set BEFORE assigning selection
    ddUnit.selection = unitIdx;

    var presetIdx = parseInt(S("preset", 1), 10);
    if (isNaN(presetIdx) || presetIdx < 0 || presetIdx >= PRESETS.length) presetIdx = 1;
    ddPreset.selection = presetIdx;
    if (S("orient", "p") === "l") rbLandscape.value = true; else rbPortrait.value = true;

    pageW.text = S("pw", pageW.text); pageH.text = S("ph", pageH.text);
    itemW.text = S("iw", itemW.text); itemH.text = S("ih", itemH.text);
    copies.text = S("copies", "0");
    chkOverride.value = (S("override", "0") === "1");
    chkExtra.value = (S("extra", "1") === "1");
    chkSelAB.value = (S("selab", "1") === "1");
    chkClip.value = (S("clip", "1") === "1");
    if (S("smode", "0") === "1") rbSizeCustom.value = true; else rbSizeAuto.value = true;

    if (S("mmode", "0") === "1") rbMarCustom.value = true; else rbMarAuto.value = true;
    mTop.text = S("mt", mTop.text); mBottom.text = S("mb", mBottom.text);
    mLeft.text = S("ml", mLeft.text); mRight.text = S("mr", mRight.text);
    ddAlign.selection = parseInt(S("align", 0), 10) === 1 ? 1 : 0;

    if (S("gmode", "0") === "1") rbGapCustom.value = true; else rbGapAuto.value = true;
    gapX.text = S("gx", gapX.text); gapY.text = S("gy", gapY.text);

    chkMarks.value = (S("marks", "1") === "1");
    chkBackMarks.value = (S("backmarks", "0") === "1");
    markLen.text = S("mlen", markLen.text); markOff.text = S("moff", markOff.text); markWt.text = S("mwt", markWt.text);
    var flipSaved = parseInt(S("flipmode", 0), 10);
    if (isNaN(flipSaved) || flipSaved < 0 || flipSaved > 3) flipSaved = 0;
    ddFlip.selection = flipSaved;

    srcFront.setType(parseInt(S("fType", hasSel ? 0 : 2), 10));
    srcFront.ef.text = S("fPath", ""); srcFront.ei.text = S("fIdx", "1");
    var bt = parseInt(S("bType", hasSel ? 0 : 2), 10);
    if (isNaN(bt) || bt < 0 || bt > 3) bt = hasSel ? 0 : 2;
    srcBack.setType(bt);
    srcBack.ef.text = S("bPath", ""); srcBack.ei.text = S("bIdx", "2");

    var sidesSaved = parseInt(S("sides", 0), 10);
    if (sidesSaved === 1) rbSideBack.value = true;
    else if (sidesSaved === 2) rbSideBoth.value = true;
    else rbSideFront.value = true;
    ddArr.selection = parseInt(S("arr", 0), 10) === 1 ? 1 : 0;

    // ---------------------------------------------------------------- dialog behaviour
    function currentUnitF() { return UNITS[ddUnit.selection.index].f; }

    ddUnit.onChange = function () {
        var newF = currentUnitF();
        for (var k = 0; k < numericFields.length; k++) {
            var val = num(numericFields[k]);
            if (!isNaN(val)) numericFields[k].text = fmt(val * lastUnitF / newF);
        }
        lastUnitF = newF;
    };

    function applyPreset() {
        var pr = PRESETS[ddPreset.selection.index];
        var isCustom = (pr.name === "Custom");
        pageW.enabled = isCustom;
        pageH.enabled = isCustom;
        if (!isCustom) {
            var f = currentUnitF();
            pageW.text = fmt(pr.w * MM_TO_PT / f);
            pageH.text = fmt(pr.h * MM_TO_PT / f);
        }
    }
    ddPreset.onChange = applyPreset;
    applyPreset();

    function applyMarginState() {
        var c = rbMarCustom.value;
        mTop.enabled = mBottom.enabled = mLeft.enabled = mRight.enabled = c;
        ddAlign.enabled = c;
    }
    rbMarAuto.onClick = applyMarginState;
    rbMarCustom.onClick = applyMarginState;
    applyMarginState();

    function applyGapState() {
        var c = rbGapCustom.value;
        gapX.enabled = gapY.enabled = c;
    }
    rbGapAuto.onClick = applyGapState;
    rbGapCustom.onClick = applyGapState;
    applyGapState();

    function applyMarksState() {
        markLen.enabled = markOff.enabled = markWt.enabled = chkMarks.value;
        chkBackMarks.enabled = chkMarks.value && rbSideBoth.value;
    }
    chkMarks.onClick = applyMarksState;
    applyMarksState();

    function applySidesState() {
        var fr = rbSideFront.value || rbSideBoth.value;
        var bk = rbSideBack.value || rbSideBoth.value;
        srcFront.panel.enabled = fr;
        srcBack.panel.enabled = bk;
        if (fr) srcFront.refresh();
        if (bk) srcBack.refresh();
        ddFlip.enabled = bk;
        ddArr.enabled = true;
        applyMarksState();
        applySizeState();
    }

    // typed size fields are needed for Custom size, or when a placeholder box is used
    function applySizeState() {
        var needTyped = rbSizeCustom.value ||
            (srcFront.panel.enabled && srcFront.types[srcFront.dd.selection.index] === 3) ||
            (srcBack.panel.enabled && srcBack.types[srcBack.dd.selection.index] === 3);
        itemW.enabled = itemH.enabled = needTyped;
        chkOverride.enabled = rbSizeCustom.value;
    }
    rbSizeAuto.onClick = applySizeState;
    rbSizeCustom.onClick = applySizeState;
    var oldFrontChange = srcFront.dd.onChange;
    srcFront.dd.onChange = function () { oldFrontChange(); applySizeState(); };
    var oldBackChange = srcBack.dd.onChange;
    srcBack.dd.onChange = function () { oldBackChange(); applySizeState(); };
    rbSideFront.onClick = applySidesState;
    rbSideBack.onClick = applySidesState;
    rbSideBoth.onClick = applySidesState;
    applySidesState();

    if (dlg.show() !== 1) return;

    // ---------------------------------------------------------------- read values
    var F = currentUnitF();
    var presetObj = PRESETS[ddPreset.selection.index];

    var v = {
        pw: num(pageW), ph: num(pageH), iw: num(itemW), ih: num(itemH),
        mt: num(mTop), mb: num(mBottom), ml: num(mLeft), mr: num(mRight),
        gx: num(gapX), gy: num(gapY),
        len: num(markLen), off: num(markOff), wt: num(markWt)
    };
    for (var key in v) {
        if (v.hasOwnProperty(key) && isNaN(v[key])) {
            alert("Please enter valid numbers in all fields.");
            return;
        }
    }
    var copiesN = parseInt(copies.text, 10);
    if (isNaN(copiesN) || copiesN < 0) copiesN = 0;

    var PW = v.pw * F, PH = v.ph * F;
    if (presetObj.name !== "Custom") {
        if (rbLandscape.value && PW < PH) { var t1 = PW; PW = PH; PH = t1; }
        if (rbPortrait.value && PW > PH) { var t2 = PW; PW = PH; PH = t2; }
    }
    var marginAuto = rbMarAuto.value;
    var gapAuto = rbGapAuto.value;

    var MT = v.mt * F, MB = v.mb * F, ML = v.ml * F, MR = v.mr * F;
    var GX = Math.max(0, v.gx * F), GY = Math.max(0, v.gy * F);
    var typedW = v.iw * F, typedH = v.ih * F;
    var customSize = rbSizeCustom.value;
    var overrideOn = customSize && chkOverride.value;
    var doFront = rbSideFront.value || rbSideBoth.value;
    var doBack = rbSideBack.value || rbSideBoth.value;
    var doMarks = chkMarks.value;
    var doBackMarks = doMarks && (rbSideBack.value || chkBackMarks.value);
    var MLEN = v.len * F, MOFF = v.off * F, MWT = v.wt;
    var anchorTL = (!marginAuto) && (ddAlign.selection.index === 1);

    if (PW <= 0 || PH <= 0 || typedW <= 0 || typedH <= 0) {
        alert("Sizes must be greater than zero.");
        return;
    }
    if (!marginAuto && (MT < 0 || MB < 0 || ML < 0 || MR < 0)) {
        alert("Margins cannot be negative.");
        return;
    }

    // AUTO margin: at least 5 mm, and at least enough for the crop marks
    var autoMargin = Math.max(AUTO_MIN_MARGIN, doMarks ? (MOFF + MLEN) : 0);

    function specOf(src) {
        var idx = parseInt(src.ei.text, 10);
        if (isNaN(idx) || idx < 1) idx = 1;
        return { type: src.types[src.dd.selection.index], path: src.ef.text, idx: idx };
    }
    var fSpec = specOf(srcFront), bSpec = specOf(srcBack);
    var hasBack = doBack;

    // ---------------------------------------------------------------- save settings
    saveSettings({
        unit: ddUnit.selection.index, preset: ddPreset.selection.index,
        orient: rbLandscape.value ? "l" : "p",
        pw: pageW.text, ph: pageH.text, iw: itemW.text, ih: itemH.text, copies: copies.text,
        override: chkOverride.value ? 1 : 0,
        smode: customSize ? 1 : 0,
        extra: chkExtra.value ? 1 : 0,
        selab: chkSelAB.value ? 1 : 0,
        clip: chkClip.value ? 1 : 0,
        mmode: marginAuto ? 0 : 1,
        mt: mTop.text, mb: mBottom.text, ml: mLeft.text, mr: mRight.text,
        align: ddAlign.selection.index,
        gmode: gapAuto ? 0 : 1,
        gx: gapX.text, gy: gapY.text,
        marks: chkMarks.value ? 1 : 0, backmarks: chkBackMarks.value ? 1 : 0,
        mlen: markLen.text, moff: markOff.text, mwt: markWt.text,
        flipmode: ddFlip.selection.index,
        sides: rbSideBoth.value ? 2 : (rbSideBack.value ? 1 : 0),
        arr: ddArr.selection.index,
        fType: fSpec.type, fPath: fSpec.path, fIdx: fSpec.idx,
        bType: bSpec.type, bPath: bSpec.path, bIdx: bSpec.idx
    });

    // ---------------------------------------------------------------- source acquisition
    var doc = null;

    // objects that belong to one artboard: an object is kept only if THIS artboard is
    // the one it overlaps most, so overflow from neighbouring artboards is not pulled in
    function collect(srcDoc, abIdx) {
        app.activeDocument = srcDoc;
        var rects = [];
        for (var a0 = 0; a0 < srcDoc.artboards.length; a0++) {
            var rr0 = srcDoc.artboards[a0].artboardRect;
            rects.push([rr0[0], rr0[1], rr0[2], rr0[3]]);
        }
        srcDoc.artboards.setActiveArtboardIndex(abIdx);
        srcDoc.selection = null;
        srcDoc.selectObjectsOnActiveArtboard();
        var sl = srcDoc.selection, items = [];
        if (sl && typeof sl !== "string") {
            for (var i = 0; i < sl.length; i++) {
                if (rects.length === 1) { items.push(sl[i]); continue; }
                var b = sl[i].visibleBounds, best = -1, bestArea = 0;
                for (var q = 0; q < rects.length; q++) {
                    var w0 = Math.min(b[2], rects[q][2]) - Math.max(b[0], rects[q][0]);
                    var h0 = Math.min(b[1], rects[q][1]) - Math.max(b[3], rects[q][3]);
                    if (w0 > 0 && h0 > 0 && w0 * h0 > bestArea) { bestArea = w0 * h0; best = q; }
                }
                if (best === abIdx) items.push(sl[i]);
            }
        }
        srcDoc.selection = null;
        if (items.length === 0) return null;
        var r = srcDoc.artboards[abIdx].artboardRect;
        return { items: items, ub: unionBounds(items), ref: [r[0], r[1], r[2], r[3]] };
    }

    function clipTo(g, left, top, w, h) {
        var cr = g.pathItems.rectangle(top, left, w, h);
        cr.filled = false;
        cr.stroked = false;
        cr.clipping = true;
        g.clipped = true;
    }

    // Copies the design into a group. The group's anchor (ax, ay) is the top-left corner
    // of the ITEM RECTANGLE (artboard / file area) in document coordinates, measured
    // before any clipping. Placement uses this anchor, never the bounds of a clipped
    // group, so clipped items always land exactly on their cell.
    function buildGroup(data, layer) {
        app.activeDocument = doc;
        var g = layer.groupItems.add();
        for (var i = 0; i < data.items.length; i++) {
            var d = data.items[i].duplicate(layer, ElementPlacement.PLACEATEND);
            try { d.locked = false; } catch (eLk) { }
            d.move(g, ElementPlacement.PLACEATEND);
        }
        var gb0 = g.visibleBounds;   // read BEFORE clipping
        return {
            g: g,
            ax: gb0[0] + (data.ref[0] - data.ub[0]),
            ay: gb0[1] + (data.ref[1] - data.ub[1]),
            natW: data.ref[2] - data.ref[0],
            natH: data.ref[1] - data.ref[3],
            overflow: true      // may have parts outside the item rectangle
        };
    }

    // cellW / cellH: when given (back side) the item size is forced to the front's size
    function makeMaster(spec, layer, cellW, cellH) {
        var m = null;
        app.activeDocument = doc;
        doc.activeLayer = layer;

        if (spec.type === 0) {
            if (!hasSel) return { err: "No artwork is selected in the open document." };
            var selRef = (chkSelAB.value && selABRect) ? selABRect : selBounds;
            m = buildGroup({ items: selItems, ub: selBounds, ref: selRef }, layer);

        } else if (spec.type === 1) {
            if (!origDoc) return { err: "No document is open." };
            var ai0 = spec.idx - 1;
            if (ai0 >= origDoc.artboards.length) return { err: "The open document has only " + origDoc.artboards.length + " artboard(s)." };
            var d1 = collect(origDoc, ai0);
            if (!d1) return { err: "No artwork found on artboard " + spec.idx + " (hidden layers are ignored)." };
            m = buildGroup(d1, layer);

        } else if (spec.type === 2) {
            var f = new File(spec.path);
            if (spec.path === "" || !f.exists) return { err: "File not found:\n" + spec.path };
            var ext = f.name.split(".").pop().toLowerCase();

            if (RASTER_EXT[ext]) {
                app.activeDocument = doc;
                doc.activeLayer = layer;
                var pl = layer.placedItems.add();
                pl.file = f;
                try { pl.embed(); } catch (eEmb) { }
                var it = layer.pageItems[0];
                var gR = layer.groupItems.add();
                it.move(gR, ElementPlacement.PLACEATEND);
                var rb = gR.visibleBounds;
                m = { g: gR, ax: rb[0], ay: rb[1], natW: rb[2] - rb[0], natH: rb[1] - rb[3], overflow: false };
            } else {
                var uil = app.userInteractionLevel;
                var fdoc = null;
                app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
                try {
                    if (ext === "pdf") {
                        try { app.preferences.PDFFileOptions.pageToOpen = spec.idx; } catch (ePg) { }
                    }
                    fdoc = app.open(f);
                } catch (eOpen) {
                    app.userInteractionLevel = uil;
                    return { err: "Could not open the file:\n" + f.fsName };
                }
                app.userInteractionLevel = uil;
                var abIdx = (ext === "pdf") ? 0 : spec.idx - 1;
                if (abIdx >= fdoc.artboards.length) {
                    var n0 = fdoc.artboards.length;
                    fdoc.close(SaveOptions.DONOTSAVECHANGES);
                    return { err: "That file has only " + n0 + " artboard(s)." };
                }
                var d2 = collect(fdoc, abIdx);
                if (!d2) {
                    fdoc.close(SaveOptions.DONOTSAVECHANGES);
                    return { err: "No artwork found in " + f.name + " (artboard/page " + spec.idx + ")." };
                }
                m = buildGroup(d2, layer);
                fdoc.close(SaveOptions.DONOTSAVECHANGES);
                app.activeDocument = doc;
            }

        } else { // placeholder box
            app.activeDocument = doc;
            doc.activeLayer = layer;
            var pw = cellW ? cellW : typedW, ph = cellW ? cellH : typedH;
            var gP = layer.groupItems.add();
            var rect = gP.pathItems.rectangle(0, 0, pw, ph);
            rect.filled = false;
            rect.stroked = true;
            rect.strokeWidth = 0.5;
            var gray = new CMYKColor();
            gray.cyan = 0; gray.magenta = 0; gray.yellow = 0; gray.black = 60;
            rect.strokeColor = gray;
            m = { g: gP, ax: 0, ay: 0, natW: pw, natH: ph, overflow: false };
        }

        // optional: stretch the design to the typed size instead of cropping it
        if (overrideOn && m.natW > 0 && m.natH > 0 &&
            (Math.abs(m.natW - typedW) > 0.01 || Math.abs(m.natH - typedH) > 0.01)) {
            var sx = typedW / m.natW, sy = typedH / m.natH;
            var gbA = m.g.visibleBounds;
            var offX = m.ax - gbA[0], offY = m.ay - gbA[1];   // anchor offset inside the group
            try {
                m.g.resize(sx * 100, sy * 100, true, true, true, true, (sx + sy) * 50, Transformation.CENTER);
            } catch (eRes) {
                m.g.resize(sx * 100, sy * 100);
            }
            var gbB = m.g.visibleBounds;
            m.ax = gbB[0] + offX * sx;
            m.ay = gbB[1] + offY * sy;
            m.natW = typedW;
            m.natH = typedH;
        }

        // final item size (= clip rectangle = grid cell)
        var t;
        if (overrideOn) t = { w: typedW, h: typedH };
        else if (cellW) t = { w: cellW, h: cellH };          // back side follows the front
        else if (customSize) t = { w: typedW, h: typedH };
        else t = { w: m.natW, h: m.natH };
        m.w = t.w;
        m.h = t.h;

        // hide everything outside the item rectangle (anchored at its top-left corner)
        if (chkClip.value && t.w > 0 && t.h > 0 &&
            (m.overflow || Math.abs(t.w - m.natW) > 0.01 || Math.abs(t.h - m.natH) > 0.01)) {
            try { clipTo(m.g, m.ax, m.ay, t.w, t.h); } catch (eClip) { }
        }
        return m;
    }

    function closeDoc() {
        try { doc.close(SaveOptions.DONOTSAVECHANGES); } catch (e) { }
    }

    // ---------------------------------------------------------------- create document + front master
    doc = app.documents.add(DocumentColorSpace.CMYK, PW, PH);
    var abRect = doc.artboards[0].artboardRect;   // [left, top, right, bottom]
    var left0 = abRect[0], top0 = abRect[1];
    try { doc.artboards[0].name = doFront ? "Front" : "Back"; } catch (eN) { }

    var firstLayer = doc.layers[0];
    firstLayer.name = doFront ? "Front" : "Back";

    // the first side created defines the item size
    var fm = makeMaster(doFront ? fSpec : bSpec, firstLayer);
    if (fm.err) { closeDoc(); alert(fm.err); return; }

    var IW = fm.w, IH = fm.h;
    var unitName = UNITS[ddUnit.selection.index].name;

    // ---------------------------------------------------------------- grid calculation (per axis)
    // printable length along one axis
    function availLen(P, m1, m2) {
        return marginAuto ? (P - 2 * autoMargin) : (P - m1 - m2);
    }
    var availW = availLen(PW, ML, MR);
    var availH = availLen(PH, MT, MB);

    if (IW > availW + 0.01 || IH > availH + 0.01) {
        closeDoc();
        alert("The item (" + fmt(IW / F) + " x " + fmt(IH / F) + " " + unitName +
            ") does not fit inside the printable area (" + fmt(Math.max(0, availW) / F) + " x " + fmt(Math.max(0, availH) / F) + " " + unitName + ").\n" +
            "Reduce the margins, switch Margins to Auto, or use a bigger sheet.");
        return;
    }

    // how many items fit along an axis
    function axisCount(I, avail, g) {
        var gmin = gapAuto ? 0 : g;
        var c = Math.floor((avail + gmin) / (I + gmin) + 1e-6);
        return c < 1 ? 1 : c;
    }

    // start position and gap along an axis for u items
    function axisSpace(P, I, u, m1, m2, g) {
        var avail = availLen(P, m1, m2);
        if (marginAuto) {
            if (gapAuto) {
                // leftover shared equally: margins and gaps both grow by the same amount
                var share = (avail - u * I) / (u + 1);
                return { start: autoMargin + share, gap: share };
            }
            var grid = u * I + (u - 1) * g;
            return { start: (P - grid) / 2, gap: g };
        }
        // custom margins
        if (gapAuto) {
            if (u > 1) return { start: m1, gap: (avail - u * I) / (u - 1) };
            return { start: m1 + (anchorTL ? 0 : (avail - I) / 2), gap: 0 };
        }
        var grid2 = u * I + (u - 1) * g;
        return { start: m1 + (anchorTL ? 0 : (avail - grid2) / 2), gap: g };
    }

    var cols = axisCount(IW, availW, GX);
    var rows = axisCount(IH, availH, GY);
    var capacity = cols * rows;

    // total copies wanted; extra artboards are added when they do not fit on one sheet
    var totalN = (copiesN > 0) ? copiesN : capacity;
    var capNote = "";
    if (totalN > capacity && !chkExtra.value) {
        capNote = "\nOnly " + capacity + " item(s) fit on one sheet (you asked for " + copiesN +
            "). Tick \"Extra artboards\" to place all copies.";
        totalN = capacity;
    }
    var sheets = Math.ceil(totalN / capacity);

    // geometry of the FULL grid: identical margins and gaps on every sheet
    var sx0 = axisSpace(PW, IW, cols, ML, MR, GX);
    var sy0 = axisSpace(PH, IH, rows, MT, MB, GY);

    // cell positions relative to the top-left corner of the sheet (y measured DOWN)
    var allCells = [];
    for (var rr = 0; rr < rows; rr++) {
        for (var cc = 0; cc < cols; cc++) {
            allCells.push({ x: sx0.start + cc * (IW + sx0.gap), y: sy0.start + rr * (IH + sy0.gap) });
        }
    }
    function cellsFor(k) {
        var cnt = Math.min(capacity, totalN - k * capacity);
        return allCells.slice(0, cnt);
    }

    // actual margins that resulted
    var gridW = cols * IW + (cols - 1) * sx0.gap;
    var gridH = rows * IH + (rows - 1) * sy0.gap;
    var actL = sx0.start, actR = PW - (sx0.start + gridW);
    var actT = sy0.start, actB = PH - (sy0.start + gridH);

    // back page flip: 0 none, 1 horizontal, 2 vertical, 3 both
    var flipMode = ddFlip.selection.index;

    function mapRel(x, y, mode) {
        if (mode === 1 || mode === 3) x = PW - x - IW;
        if (mode === 2 || mode === 3) y = PH - y - IH;
        return { x: x, y: y };
    }

    // ---------------------------------------------------------------- placing copies
    // moves an item that still sits at the master's original position so that its
    // anchor (top-left of the item rectangle) lands on absX / absY
    function placeAtRef(g, m, absX, absY) {
        g.translate(absX - m.ax, absY - m.ay);
    }

    // sheetList: [{ox, oy, cells}]  - places copies of master m on every listed sheet
    function placeSide(m, sheetList, mode) {
        var first = null;
        for (var s2 = 0; s2 < sheetList.length; s2++) {
            var sh = sheetList[s2];
            for (var k = 0; k < sh.cells.length; k++) {
                var p = mapRel(sh.cells[k].x, sh.cells[k].y, mode);
                var ax = sh.ox + p.x, ay = sh.oy - p.y;
                if (first === null) {
                    first = [ax, ay];            // the master itself goes here (moved last)
                } else {
                    var dup = m.g.duplicate();
                    placeAtRef(dup, m, ax, ay);
                }
            }
        }
        if (first !== null) placeAtRef(m.g, m, first[0], first[1]);
    }

    // ---------------------------------------------------------------- crop marks
    var warned = false;
    var marksLayer = null;
    var strokeCol = null;

    function drawMarks(ox, oy, mode, cellList) {
        if (!marksLayer) {
            marksLayer = doc.layers.add();
            marksLayer.name = "Crop Marks";
            try {
                strokeCol = doc.swatches.getByName("[Registration]").color;
            } catch (e) {
                strokeCol = new CMYKColor();
                strokeCol.cyan = 0; strokeCol.magenta = 0; strokeCol.yellow = 0; strokeCol.black = 100;
            }
        }

        function line(x1, y1, x2, y2) {
            var pi = marksLayer.pathItems.add();
            pi.setEntirePath([[ox + x1, oy - y1], [ox + x2, oy - y2]]);
            pi.filled = false;
            pi.stroked = true;
            pi.strokeWidth = MWT;
            pi.strokeColor = strokeCol;
        }

        var xs = [], ys = [], seenX = {}, seenY = {};
        var minX = 1e12, maxX = -1e12, minY = 1e12, maxY = -1e12;
        for (var k = 0; k < cellList.length; k++) {
            var p = mapRel(cellList[k].x, cellList[k].y, mode);
            var xa = p.x, xb = p.x + IW, ya = p.y, yb = p.y + IH;
            var keys = [["x", xa], ["x", xb], ["y", ya], ["y", yb]];
            for (var q = 0; q < keys.length; q++) {
                var kk = String(Math.round(keys[q][1] * 100));
                if (keys[q][0] === "x") { if (!seenX[kk]) { seenX[kk] = 1; xs.push(keys[q][1]); } }
                else { if (!seenY[kk]) { seenY[kk] = 1; ys.push(keys[q][1]); } }
            }
            if (xa < minX) minX = xa;
            if (xb > maxX) maxX = xb;
            if (ya < minY) minY = ya;
            if (yb > maxY) maxY = yb;
        }

        function sideLen(avail) {
            if (avail < 0.5) { warned = true; return 0; }
            if (avail < MLEN) { warned = true; return avail; }
            return MLEN;
        }
        var lenTop = sideLen(minY - MOFF);
        var lenBottom = sideLen(PH - maxY - MOFF);
        var lenLeft = sideLen(minX - MOFF);
        var lenRight = sideLen(PW - maxX - MOFF);

        for (var a = 0; a < xs.length; a++) {
            if (lenTop > 0) line(xs[a], minY - MOFF, xs[a], minY - MOFF - lenTop);
            if (lenBottom > 0) line(xs[a], maxY + MOFF, xs[a], maxY + MOFF + lenBottom);
        }
        for (var d = 0; d < ys.length; d++) {
            if (lenLeft > 0) line(minX - MOFF, ys[d], minX - MOFF - lenLeft, ys[d]);
            if (lenRight > 0) line(maxX + MOFF, ys[d], maxX + MOFF + lenRight, ys[d]);
        }
    }

    // ---------------------------------------------------------------- artboards
    // order: Front 1, Back 1, Front 2, Back 2 ...  (handy for double-sided printing)
    var seq = [];
    for (var sk = 0; sk < sheets; sk++) {
        if (doFront) seq.push({ side: 0, k: sk });
        if (doBack) seq.push({ side: 1, k: sk });
    }

    var inColumn = (ddArr.selection.index === 1);
    var abGap = 56.7;   // 20 mm between artboards
    var frontSheets = [], backSheets = [];
    var abNames = [];
    var abLimit = false;

    for (var j = 0; j < seq.length; j++) {
        var abx = inColumn ? left0 : left0 + j * (PW + abGap);
        var aby = inColumn ? top0 - j * (PH + abGap) : top0;
        if (j > 0) {
            try {
                doc.artboards.add([abx, aby, abx + PW, aby - PH]);
            } catch (eAdd) {
                abLimit = true;
                seq.length = j;
                break;
            }
        }
        var nm = (seq[j].side === 0 ? "Front" : "Back") + (sheets > 1 ? " " + (seq[j].k + 1) : "");
        try { doc.artboards[j].name = nm; } catch (eNm) { }
        abNames.push(nm);
        var entry = { ox: abx, oy: aby, cells: cellsFor(seq[j].k) };
        if (seq[j].side === 0) frontSheets.push(entry); else backSheets.push(entry);
    }

    // ---------------------------------------------------------------- build
    var backNote = "";
    var e1, e2;

    if (doFront) {
        placeSide(fm, frontSheets, 0);
        if (doMarks) {
            for (e1 = 0; e1 < frontSheets.length; e1++) {
                drawMarks(frontSheets[e1].ox, frontSheets[e1].oy, 0, frontSheets[e1].cells);
            }
        }
    }

    if (doBack) {
        var bm = null;
        if (doFront) {
            var backLayer = doc.layers.add();
            backLayer.name = "Back";
            bm = makeMaster(bSpec, backLayer, IW, IH);
            if (bm.err) {
                alert("The front side was created, but the back side failed:\n" + bm.err);
                bm = null;
            } else if (Math.abs(bm.natW - IW) > 1 || Math.abs(bm.natH - IH) > 1) {
                backNote = "\n\nNote: the back design (" + fmt(bm.natW / F) + " x " + fmt(bm.natH / F) +
                    ") is not the same size as the front item (" + fmt(IW / F) + " x " + fmt(IH / F) +
                    "). It is aligned from its top-left corner and " +
                    (chkClip.value ? "clipped" : "positioned") + " to the front's item size.";
            }
        } else {
            bm = fm;   // back only: the first master already is the back artwork
        }
        if (bm) {
            placeSide(bm, backSheets, flipMode);
            if (doBackMarks) {
                for (e2 = 0; e2 < backSheets.length; e2++) {
                    drawMarks(backSheets[e2].ox, backSheets[e2].oy, flipMode, backSheets[e2].cells);
                }
            }
        }
    }

    // ---------------------------------------------------------------- finish
    try { app.executeMenuCommand("fitall"); } catch (eFit) { }
    app.redraw();

    var flipNames = ["same positions as front", "flipped horizontally", "flipped vertically", "flipped both ways"];
    var msg = "Done.\n" + totalN + " item(s) on " + sheets + " sheet(s)  -  " + capacity + " per full sheet (" +
        cols + " column(s) x " + rows + " row(s))" +
        "\nItem size: " + fmt(IW / F) + " x " + fmt(IH / F) + " " + unitName +
        "\nSheet: " + fmt(PW / F) + " x " + fmt(PH / F) + " " + unitName +
        "\n\nMargins (" + (marginAuto ? "auto" : "custom") + ")  T / B / L / R: " +
        fmt(actT / F) + " / " + fmt(actB / F) + " / " + fmt(actL / F) + " / " + fmt(actR / F) + " " + unitName +
        "\nGap (" + (gapAuto ? "auto" : "custom") + ")  horizontal / vertical: " +
        (cols > 1 ? fmt(sx0.gap / F) : "-") + " / " + (rows > 1 ? fmt(sy0.gap / F) : "-") + " " + unitName;

    msg += "\n\nArtboards: " + (abNames.length <= 8 ? abNames.join(", ") : abNames.length + " created") +
        " (" + (inColumn ? "in a column" : "in a row") + ")";
    if (doBack) msg += "\nBack page: " + flipNames[flipMode] + ".";
    if (abLimit) msg += "\n\nIllustrator could not create more artboards, so some copies were not placed.";
    msg += capNote + backNote;
    if (warned) {
        msg += "\n\nNote: the margin is too small for full-length crop marks on some sides, so those marks were shortened or skipped. Increase the margin or reduce the mark length/offset.";
    }
    alert(msg);

})();
