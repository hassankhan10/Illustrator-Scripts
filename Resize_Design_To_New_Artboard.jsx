#target illustrator
/*
 Resize Design To New Artboard  (v3)
 -----------------------------------------------------------
 Copies everything on the ACTIVE artboard to a NEW artboard of any
 size (paper sizes in mm, social media sizes in pixels, or custom).

  - Every object keeps the same relative position as the original.
  - Text stays live text, vectors stay vectors.
  - The copy is placed on brand-new, separate layers (one new layer
    for each original layer, same names + a size tag). Nothing is
    grouped, and nothing is added to your original layers.
  - Your original artboard and artwork are NOT touched.

 How to run:  File > Scripts > Other Script...  > pick this file
*/

(function () {

    if (app.documents.length === 0) {
        alert("Please open a document first.");
        return;
    }

    var doc = app.activeDocument;
    var srcIndex = doc.artboards.getActiveArtboardIndex();
    var srcBoard = doc.artboards[srcIndex];
    var srcRect = srcBoard.artboardRect; // [left, top, right, bottom]
    var srcW = srcRect[2] - srcRect[0];
    var srcH = srcRect[1] - srcRect[3];

    // ---------- units (Illustrator: 1 px = 1 pt) ----------
    var UNITS = [
        { name: "mm",   pt: 2.834645669 },
        { name: "cm",   pt: 28.34645669 },
        { name: "inch", pt: 72 },
        { name: "pt",   pt: 1 },
        { name: "px",   pt: 1 }
    ];

    // ---------- paper presets (millimetres, portrait) ----------
    var PAPER = [
        { name: "A0", w: 841, h: 1189 },
        { name: "A1", w: 594, h: 841 },
        { name: "A2", w: 420, h: 594 },
        { name: "A3", w: 297, h: 420 },
        { name: "A4", w: 210, h: 297 },
        { name: "A5", w: 148, h: 210 },
        { name: "A6", w: 105, h: 148 },
        { name: "A7", w: 74,  h: 105 },
        { name: "Letter",  w: 215.9, h: 279.4 },
        { name: "Legal",   w: 215.9, h: 355.6 },
        { name: "Tabloid", w: 279.4, h: 431.8 }
    ];

    // ---------- social media presets (pixels) ----------
    var SOCIAL = [
        // Instagram
        { name: "Instagram - Post (square)",    w: 1080, h: 1080 },
        { name: "Instagram - Post (portrait)",  w: 1080, h: 1350 },
        { name: "Instagram - Post (landscape)", w: 1080, h: 566 },
        { name: "Instagram - Story / Reel",     w: 1080, h: 1920 },
        { name: "Instagram - Profile photo",    w: 320,  h: 320 },
        // Facebook
        { name: "Facebook - Post",              w: 1200, h: 630 },
        { name: "Facebook - Cover photo",       w: 851,  h: 315 },
        { name: "Facebook - Story",             w: 1080, h: 1920 },
        { name: "Facebook - Event cover",       w: 1920, h: 1005 },
        { name: "Facebook - Ad (link)",         w: 1200, h: 628 },
        { name: "Facebook - Profile photo",     w: 170,  h: 170 },
        // X (Twitter)
        { name: "X Twitter - Post image",       w: 1600, h: 900 },
        { name: "X Twitter - Header",           w: 1500, h: 500 },
        { name: "X Twitter - Profile photo",    w: 400,  h: 400 },
        // LinkedIn
        { name: "LinkedIn - Post",              w: 1200, h: 627 },
        { name: "LinkedIn - Profile cover",     w: 1584, h: 396 },
        { name: "LinkedIn - Company cover",     w: 1128, h: 191 },
        { name: "LinkedIn - Article cover",     w: 1280, h: 720 },
        { name: "LinkedIn - Profile photo",     w: 400,  h: 400 },
        // YouTube
        { name: "YouTube - Thumbnail",          w: 1280, h: 720 },
        { name: "YouTube - Video (Full HD)",    w: 1920, h: 1080 },
        { name: "YouTube - Channel banner",     w: 2560, h: 1440 },
        { name: "YouTube - Shorts",             w: 1080, h: 1920 },
        { name: "YouTube - Channel icon",       w: 800,  h: 800 },
        // TikTok
        { name: "TikTok - Video",               w: 1080, h: 1920 },
        { name: "TikTok - Profile photo",       w: 200,  h: 200 },
        // Pinterest
        { name: "Pinterest - Pin",              w: 1000, h: 1500 },
        { name: "Pinterest - Pin (square)",     w: 1000, h: 1000 },
        // Snapchat / WhatsApp / Twitch
        { name: "Snapchat - Snap / Story",      w: 1080, h: 1920 },
        { name: "Snapchat - Geofilter",         w: 1080, h: 2340 },
        { name: "WhatsApp - Status",            w: 1080, h: 1920 },
        { name: "Twitch - Channel banner",      w: 1200, h: 480 },
        { name: "Twitch - Profile photo",       w: 256,  h: 256 }
    ];

    // ---------- dialog ----------
    var win = new Window("dialog", "Resize Design to New Artboard");
    win.orientation = "column";
    win.alignChildren = "fill";

    win.add("statictext", undefined,
        "Source artboard: " + srcBoard.name + "  (" +
        (srcW / UNITS[0].pt).toFixed(1) + " x " + (srcH / UNITS[0].pt).toFixed(1) + " mm  /  " +
        srcW.toFixed(0) + " x " + srcH.toFixed(0) + " px)");

    var pSize = win.add("panel", undefined, "Target size");
    pSize.alignChildren = "left";

    var gCat = pSize.add("group");
    gCat.add("statictext", undefined, "Category:");
    var ddCat = gCat.add("dropdownlist", undefined,
        ["Paper sizes (mm)", "Social media (pixels)", "Custom size"]);
    ddCat.selection = 0;
    ddCat.preferredSize.width = 220;

    var ddSize = pSize.add("dropdownlist", undefined, []);
    ddSize.preferredSize.width = 330;

    var gCustom = pSize.add("group");
    gCustom.add("statictext", undefined, "Width:");
    var etW = gCustom.add("edittext", undefined, "148");
    etW.characters = 7;
    gCustom.add("statictext", undefined, "Height:");
    var etH = gCustom.add("edittext", undefined, "210");
    etH.characters = 7;
    var ddUnit = gCustom.add("dropdownlist", undefined, ["mm", "cm", "inch", "pt", "px"]);
    ddUnit.selection = 0;
    gCustom.enabled = false;

    function currentList() {
        var c = ddCat.selection.index;
        return c === 0 ? PAPER : (c === 1 ? SOCIAL : null);
    }

    function applyPreset() {
        var list = currentList();
        if (!list || !ddSize.selection) return;
        var p = list[ddSize.selection.index];
        etW.text = String(p.w);
        etH.text = String(p.h);
        ddUnit.selection = (ddCat.selection.index === 0) ? 0 : 4; // mm or px
    }

    function fillSizes() {
        var c = ddCat.selection.index;
        var list = currentList();
        ddSize.removeAll();
        if (list) {
            for (var i = 0; i < list.length; i++) {
                ddSize.add("item", list[i].name + "   (" + list[i].w + " x " + list[i].h +
                    (c === 0 ? " mm)" : " px)"));
            }
            ddSize.enabled = true;
            gCustom.enabled = false;
            ddSize.selection = (c === 0) ? 5 : 0; // A5 / first social size
            applyPreset();
        } else {
            ddSize.add("item", "Type your own size below");
            ddSize.selection = 0;
            ddSize.enabled = false;
            gCustom.enabled = true;
        }
    }
    ddCat.onChange = fillSizes;
    ddSize.onChange = applyPreset;
    fillSizes();

    var pOpt = win.add("panel", undefined, "Options");
    pOpt.alignChildren = "left";
    var rFit = pOpt.add("radiobutton", undefined, "Keep proportions (same layout; centred only if page ratio differs)");
    var rStretch = pOpt.add("radiobutton", undefined, "Stretch to fill exact size (may distort if ratio differs)");
    rFit.value = true;
    var cbOrient = pOpt.add("checkbox", undefined, "Match source orientation (paper sizes only)");
    cbOrient.value = true;
    var cbStroke = pOpt.add("checkbox", undefined, "Scale stroke widths");
    cbStroke.value = true;
    var cbOutline = pOpt.add("checkbox", undefined, "Convert copied text to outlines (guarantees identical look; text no longer editable)");
    cbOutline.value = false;

    var gBtn = win.add("group");
    gBtn.alignment = "right";
    gBtn.add("button", undefined, "Create", { name: "ok" });
    gBtn.add("button", undefined, "Cancel", { name: "cancel" });

    if (win.show() !== 1) return;

    // ---------- read target size ----------
    var catIdx = ddCat.selection.index;
    var unit = UNITS[ddUnit.selection.index];
    var tW = parseFloat(etW.text) * unit.pt;
    var tH = parseFloat(etH.text) * unit.pt;

    if (isNaN(tW) || isNaN(tH) || tW <= 0 || tH <= 0) {
        alert("Please enter a valid width and height.");
        return;
    }

    var tag;
    if (catIdx === 2) {
        tag = etW.text + "x" + etH.text + " " + unit.name;
    } else {
        tag = currentList()[ddSize.selection.index].name;
    }

    // Only paper sizes get auto-rotated; social sizes are used exactly as listed
    if (catIdx === 0 && cbOrient.value) {
        if ((srcW > srcH) !== (tW > tH)) {
            var tmp = tW; tW = tH; tH = tmp;
        }
    }

    if (tW > 16383 || tH > 16383) {
        alert("Illustrator's maximum artboard size is 16383 pt/px (about 5779 mm).");
        return;
    }

    // ---------- scale factors ----------
    var sx, sy;
    if (rFit.value) {
        sx = sy = Math.min(tW / srcW, tH / srcH);
    } else {
        sx = tW / srcW;
        sy = tH / srcH;
    }
    var offX = (tW - srcW * sx) / 2; // centring offsets (0 when ratios match / stretching)
    var offY = (tH - srcH * sy) / 2;

    // ---------- new artboard (right of all existing ones) ----------
    var maxRight = srcRect[2];
    for (var a = 0; a < doc.artboards.length; a++) {
        var r = doc.artboards[a].artboardRect;
        if (r[2] > maxRight) maxRight = r[2];
    }
    var gap = 100;
    var nl = maxRight + gap;
    var nt = srcRect[1];
    var newBoard = doc.artboards.add([nl, nt, nl + tW, nt - tH]);
    newBoard.name = tag + " - " + srcBoard.name;
    var newBoardIndex = doc.artboards.length - 1;

    // ---------- helpers ----------
    function intersectsSource(vb) { // vb = [left, top, right, bottom]
        return vb[2] > srcRect[0] && vb[0] < srcRect[2] &&
               vb[3] < srcRect[1] && vb[1] > srcRect[3];
    }

    var copies = [];
    var newTopLayers = [];

    // ---------- text safety: make sure no text is cut off ----------
    function isOverflowing(tf) {
        try {
            var shown = 0;
            for (var i = 0; i < tf.lines.length; i++) shown += tf.lines[i].characters.length;
            return shown < tf.characters.length;
        } catch (e) { return false; }
    }

    // grow an overflowing area-text box (downward) until every character shows
    function growUntilFits(tf) {
        try {
            if (tf.kind !== TextType.AREATEXT) return;
            if (tf.previousFrame || tf.nextFrame) return; // threaded text: leave as is
            var guard = 0;
            while (isOverflowing(tf) && guard < 80) {
                var path = tf.textPath;
                path.height = path.height * 1.04;
                guard++;
            }
        } catch (e) {}
    }

    // process an object (and everything inside it); returns the object to keep
    function fixText(item) {
        try { item.locked = false; } catch (e0) {}
        if (item.typename === "TextFrame") {
            growUntilFits(item);
            if (cbOutline.value) {
                try { return item.createOutline(); } catch (e1) {}
            }
            return item;
        }
        if (item.typename === "GroupItem") {
            var kids = [];
            for (var i = 0; i < item.pageItems.length; i++) kids.push(item.pageItems[i]);
            for (var k = 0; k < kids.length; k++) fixText(kids[k]);
        }
        return item;
    }

    // duplicate one object into the NEW layer, scale it, and position it
    function copyItem(item, destLayer) {
        var ob = item.geometricBounds; // [left, top, right, bottom]
        var dup = item.duplicate(destLayer, ElementPlacement.PLACEATBEGINNING);
        try { dup.locked = false; } catch (e1) {}
        dup.resize(
            sx * 100, sy * 100,
            true, true, true, true,
            cbStroke.value ? Math.min(sx, sy) * 100 : 100,
            Transformation.TOPLEFT
        );
        var wantL = nl + offX + (ob[0] - srcRect[0]) * sx;
        var wantT = nt - offY + (ob[1] - srcRect[1]) * sy;
        var nb = dup.geometricBounds;
        dup.translate(wantL - nb[0], wantT - nb[1]);
        dup = fixText(dup);
        copies.push(dup);
    }

    // copy one original layer's content into its new twin layer
    function processLayer(L, N) {
        var wasLocked = L.locked;
        try { L.locked = false; } catch (e2) {}

        // objects directly inside this layer: bottom -> top keeps stacking order
        for (var i = L.pageItems.length - 1; i >= 0; i--) {
            var it = L.pageItems[i];
            if (it.parent.typename !== "Layer") continue; // only top-level objects
            if (it.parent.name !== L.name) continue;      // not from a sub-layer
            if (it.hidden) continue;
            var vb;
            try { vb = it.visibleBounds; } catch (e3) { continue; }
            if (!intersectsSource(vb)) continue;
            copyItem(it, N);
        }

        // sub-layers: mirrored as sub-layers of the new layer
        for (var j = L.layers.length - 1; j >= 0; j--) {
            var sub = L.layers[j];
            if (!sub.visible) continue;
            var sn = N.layers.add();
            sn.name = sub.name;
            processLayer(sub, sn);
            if (sn.pageItems.length === 0 && sn.layers.length === 0) {
                sn.remove();
            } else {
                try { sn.opacity = sub.opacity; } catch (e4) {}
            }
        }

        try { L.locked = wasLocked; } catch (e5) {}
    }

    // ---------- build the new layers ----------
    var origLayers = [];
    for (var li = 0; li < doc.layers.length; li++) origLayers.push(doc.layers[li]);

    // bottom -> top so the new layers keep the same stacking order
    for (var m = origLayers.length - 1; m >= 0; m--) {
        var L = origLayers[m];
        if (!L.visible) continue;
        var N = doc.layers.add();
        try { N.zOrder(ZOrderMethod.BRINGTOFRONT); } catch (e6) {}
        N.name = L.name + " [" + tag + "]";
        processLayer(L, N);
        if (N.pageItems.length === 0 && N.layers.length === 0) {
            N.remove();
        } else {
            try { N.opacity = L.opacity; } catch (e7) {}
            newTopLayers.push(N);
        }
    }

    if (copies.length === 0) {
        try { doc.artboards[newBoardIndex].remove(); } catch (e8) {}
        alert("No visible artwork found on the active artboard.\n" +
              "Nothing was created.");
        return;
    }

    // ---------- finish ----------
    doc.artboards.setActiveArtboardIndex(newBoardIndex);
    doc.selection = copies;
    app.executeMenuCommand("fitin"); // Fit Artboard in Window

    alert("Done!\n\nNew artboard: '" + newBoard.name + "'\n" +
          "Size: " + (tW / UNITS[0].pt).toFixed(1) + " x " + (tH / UNITS[0].pt).toFixed(1) + " mm  (" +
          tW.toFixed(0) + " x " + tH.toFixed(0) + " px)\n" +
          "Scale applied: " + (sx * 100).toFixed(2) + "%" +
          (rFit.value ? "" : " x " + (sy * 100).toFixed(2) + "%") + "\n" +
          copies.length + " object(s) copied onto " + newTopLayers.length +
          " new layer(s), named '<layer name> [" + tag + "]'.");

})();
