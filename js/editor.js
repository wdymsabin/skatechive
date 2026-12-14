/* ------------------------------------------------------------------
   editor.js — wires the mockupicator controls to the deck.
   ------------------------------------------------------------------ */

(() => {
  'use strict';

  const stageEl = document.getElementById('stage');
  const stagePane = document.getElementById('stagePane');
  const statusEl = document.getElementById('status');

  const frontInput = document.getElementById('frontFile');
  const backInput = document.getElementById('backFile');
  const frontClear = document.getElementById('frontClear');
  const backClear = document.getElementById('backClear');
  const bgColor = document.getElementById('bgColor');
  const titleInput = document.getElementById('title');
  const authorInput = document.getElementById('author');
  const flipBtn = document.getElementById('flipBtn');
  const pngBtn = document.getElementById('pngBtn');
  const postBtn = document.getElementById('postBtn');

  const state = { front: null, back: null, bg: '#ffffff' };

  const deck = Deck.mount(stageEl, { draggable: true, layers: 14 });

  function setStatus(message, isError) {
    statusEl.textContent = message || '';
    statusEl.classList.toggle('is-error', Boolean(isError));
  }

  function slug(text) {
    const cleaned = String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || 'skateboard';
  }

  function applyBackground(color) {
    state.bg = color || '#ffffff';
    stagePane.style.background = state.bg;
  }

  /* ----- uploads ----- */

  async function loadIntoFile(target, input, faceName) {
    const file = input.files && input.files[0];
    if (!file) return;

    setStatus('Reading ' + faceName + ' graphic…');
    try {
      const dataUrl = await Deck.compress(file);
      if (target === 'front') {
        state.front = dataUrl;
        deck.setFront(dataUrl);
      } else {
        state.back = dataUrl;
        deck.setBack(dataUrl);
      }
      setStatus('');
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      input.value = ''; // allow re-picking the same file
    }
  }

  frontInput.addEventListener('change', () => loadIntoFile('front', frontInput, 'front'));
  backInput.addEventListener('change', () => loadIntoFile('back', backInput, 'back'));

  frontClear.addEventListener('click', () => {
    state.front = null;
    deck.setFront(null);
    setStatus('Front graphic cleared.');
  });

  backClear.addEventListener('click', () => {
    state.back = null;
    deck.setBack(null);
    setStatus('Back graphic cleared.');
  });

  /* ----- drag & drop onto the stage (sets the front) ----- */

  ['dragenter', 'dragover'].forEach((type) => {
    stagePane.addEventListener(type, (event) => {
      event.preventDefault();
      stagePane.classList.add('is-dropping');
    });
  });

  ['dragleave', 'dragend'].forEach((type) => {
    stagePane.addEventListener(type, () => stagePane.classList.remove('is-dropping'));
  });

  stagePane.addEventListener('drop', async (event) => {
    event.preventDefault();
    stagePane.classList.remove('is-dropping');
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) return;

    setStatus('Reading dropped image…');
    try {
      const dataUrl = await Deck.compress(file);
      state.front = dataUrl;
      deck.setFront(dataUrl);
      setStatus('Dropped image set as the front graphic.');
    } catch (error) {
      setStatus(error.message, true);
    }
  });

  /* ----- background colour ----- */

  bgColor.addEventListener('input', () => applyBackground(bgColor.value));
  applyBackground(bgColor.value);

  /* ----- flip ----- */

  flipBtn.addEventListener('click', () => deck.flip());

  /* ----- save as PNG ----- */

  pngBtn.addEventListener('click', async () => {
    pngBtn.disabled = true;
    setStatus('Rendering PNG…');
    try {
      const blob = await Deck.exportPng({ front: state.front, back: state.back, bg: state.bg });
      Deck.download(blob, slug(titleInput.value) + '.png');
      setStatus('PNG saved (front and back, side by side).');
    } catch (error) {
      setStatus('PNG export failed: ' + error.message, true);
    } finally {
      pngBtn.disabled = false;
    }
  });

  /* ----- post it ----- */

  postBtn.addEventListener('click', async () => {
    if (!state.front && !state.back) {
      setStatus('Add at least one graphic before posting.', true);
      return;
    }

    postBtn.disabled = true;
    setStatus('Posting…');
    try {
      const record = await Store.add({
        title: titleInput.value,
        author: authorInput.value,
        front: state.front,
        back: state.back,
        bg: state.bg
      });
      try {
        sessionStorage.setItem('skate:highlight', record.id);
      } catch (error) {
        /* private mode: highlight is optional */
      }
      window.location.href = 'gallery.html';
    } catch (error) {
      setStatus('Post failed: ' + error.message, true);
      postBtn.disabled = false;
    }
  });
})();
