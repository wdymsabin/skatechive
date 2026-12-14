/* ------------------------------------------------------------------
   deck.js — builds the 3D deck, handles rotation, image compression
   and PNG export.

     Deck.create({ front, back, layers, draggable }) -> { el, set, setFront,
                                                         setBack, flip, reset }
     Deck.mount(container, opts)  -> same, already appended
     Deck.compress(file)          -> Promise<dataURL>
     Deck.exportPng({ front, back, bg }) -> Promise<Blob>
     Deck.download(blob, name)
   ------------------------------------------------------------------ */

window.Deck = (() => {
  'use strict';

  const DEFAULTS = { front: null, back: null, layers: 12, draggable: false };
  const CSS_LAYERS = 20; // extrusion steps drawn into the exported PNG

  const clamp = (n, min, max) => (n < min ? min : n > max ? max : n);

  const applyRotation = (el) => {
    el.style.setProperty('--rx', el.dataset.rx + 'deg');
    el.style.setProperty('--ry', el.dataset.ry + 'deg');
  };

  /* ---------------- the DOM deck ---------------- */

  function makeFace(side) {
    const face = document.createElement('div');
    face.className = 'deck-face deck-face--' + side;

    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.hidden = true;

    const empty = document.createElement('span');
    empty.className = 'deck-empty';
    empty.textContent = side === 'top' ? 'front' : 'back';

    face.append(img, empty);
    return { el: face, img, empty };
  }

  function setFaceImage(face, src) {
    if (src) {
      face.img.src = src;
      face.img.hidden = false;
      face.empty.hidden = true;
    } else {
      face.img.removeAttribute('src');
      face.img.hidden = true;
      face.empty.hidden = false;
    }
  }

  function attachDrag(board) {
    let active = false;
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let originRx = 0;
    let originRy = 0;

    const read = () => ({
      rx: parseFloat(board.dataset.rx) || 0,
      ry: parseFloat(board.dataset.ry) || 0
    });

    board.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const rotation = read();
      active = true;
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      originRx = rotation.rx;
      originRy = rotation.ry;
      board.classList.add('is-dragging');
      try {
        board.setPointerCapture(pointerId);
      } catch (err) {
        /* capture is best-effort */
      }
    });

    board.addEventListener('pointermove', (event) => {
      if (!active || event.pointerId !== pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      board.dataset.ry = String(originRy + dx * 0.45);
      board.dataset.rx = String(clamp(originRx - dy * 0.45, -85, 85));
      applyRotation(board);
    });

    const release = (event) => {
      if (!active || event.pointerId !== pointerId) return;
      active = false;
      board.classList.remove('is-dragging');
      try {
        board.releasePointerCapture(pointerId);
      } catch (err) {
        /* already released */
      }
    };

    board.addEventListener('pointerup', release);
    board.addEventListener('pointercancel', release);

    board.addEventListener('dblclick', () => {
      board.dataset.rx = '-10';
      board.dataset.ry = '-24';
      applyRotation(board);
    });
  }

  function create(options) {
    const config = Object.assign({}, DEFAULTS, options || {});
    const board = document.createElement('div');
    board.className = 'board';
    board.dataset.rx = '-10';
    board.dataset.ry = '-24';

    const layerCount = Math.max(2, Math.floor(config.layers) || DEFAULTS.layers);
    for (let i = 0; i < layerCount; i += 1) {
      const offset = i / (layerCount - 1) - 0.5; // -0.5 .. 0.5 of --thick
      const layer = document.createElement('div');
      layer.className = 'deck-layer';
      layer.style.transform = 'translateZ(calc(var(--thick) * ' + offset.toFixed(4) + '))';
      board.appendChild(layer);
    }

    const top = makeFace('top');
    const bottom = makeFace('bottom');
    board.append(top.el, bottom.el);
    applyRotation(board);

    if (config.draggable) attachDrag(board);
    else board.classList.add('is-static');

    const api = {
      el: board,
      setFront: (src) => setFaceImage(top, src),
      setBack: (src) => setFaceImage(bottom, src),
      set(state) {
        setFaceImage(top, state.front);
        setFaceImage(bottom, state.back);
      },
      flip() {
        board.dataset.ry = String((parseFloat(board.dataset.ry) || 0) + 180);
        applyRotation(board);
      },
      reset() {
        board.dataset.rx = '-10';
        board.dataset.ry = '-24';
        applyRotation(board);
      }
    };

    api.set({ front: config.front, back: config.back });
    return api;
  }

  function mount(container, options) {
    const deck = create(options);
    container.appendChild(deck.el);
    return deck;
  }

  /* ---------------- image intake ---------------- */

  // Downscale + re-encode so a design fits in localStorage and posts fast.
  function compress(file, maxDimension = 1200, quality = 0.8) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) {
        reject(new Error('That file is not an image.'));
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        const longest = Math.max(img.naturalWidth, img.naturalHeight) || 1;
        const scale = Math.min(1, maxDimension / longest);
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; // flatten transparency before JPEG
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL('image/jpeg', quality));
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('That image could not be read.'));
      };

      img.src = objectUrl;
    });
  }

  /* ---------------- PNG export ---------------- */

  const loadImage = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('A deck graphic could not be loaded.'));
      img.src = src;
    });

  function roundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawCover(ctx, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  // Canvas 2D is affine-only, so the deck is drawn as a leaned
  // parallelogram: reads as a board at an angle, exports everywhere.
  function drawDeck(ctx, cfg) {
    const { cx, cy, w, h, r } = cfg;
    const a = 1;
    const b = 0;
    const c = -0.06;
    const d = 0.985;
    const ox = w * 0.055;
    const oy = w * 0.085;

    ctx.fillStyle = '#d3bd92';
    for (let i = CSS_LAYERS; i >= 1; i -= 1) {
      const f = i / CSS_LAYERS;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, cx + ox * f, cy + oy * f);
      ctx.transform(a, b, c, d, 0, 0);
      roundedRect(ctx, -w / 2, -h / 2, w, h, r);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, cx, cy);
    ctx.transform(a, b, c, d, 0, 0);
    roundedRect(ctx, -w / 2, -h / 2, w, h, r);

    ctx.save();
    ctx.clip();
    if (cfg.image) {
      drawCover(ctx, cfg.image, -w / 2, -h / 2, w, h);
    } else {
      ctx.fillStyle = '#ececec';
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function exportPng(options) {
    const config = Object.assign({ front: null, back: null, bg: '#ffffff' }, options || {});

    return Promise.all([
      config.front ? loadImage(config.front) : Promise.resolve(null),
      config.back ? loadImage(config.back) : Promise.resolve(null)
    ]).then(([frontImage, backImage]) => {
      const W = 1200;
      const H = 1000;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = config.bg || '#ffffff';
      ctx.fillRect(0, 0, W, H);

      const h = 820;
      const w = h * 0.2585;
      const r = w * 0.34;
      const cy = H / 2 - 10;
      const leftX = W / 2 - (w + 200) / 2;
      const rightX = W / 2 + (w + 200) / 2;

      drawDeck(ctx, { cx: leftX, cy, w, h, r, image: frontImage });
      drawDeck(ctx, { cx: rightX, cy, w, h, r, image: backImage });

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.font = '20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FRONT', leftX, cy + h / 2 + 46);
      ctx.fillText('BACK', rightX, cy + h / 2 + 46);

      return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('The browser refused to encode the PNG.'));
        }, 'image/png');
      });
    });
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return { create, mount, compress, exportPng, download };
})();
