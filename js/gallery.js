/* ------------------------------------------------------------------
   gallery.js — lists every posted deck, one 3D board per card.
   ------------------------------------------------------------------ */

(() => {
  'use strict';

  const grid = document.getElementById('grid');
  const statusEl = document.getElementById('status');
  const noticeEl = document.getElementById('notice');

  let highlightId = null;
  try {
    highlightId = sessionStorage.getItem('skate:highlight');
    sessionStorage.removeItem('skate:highlight');
  } catch (error) {
    highlightId = null;
  }

  function formatDate(value) {
    const date = new Date(value);
    if (isNaN(date)) return '';
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function slug(text) {
    const cleaned = String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || 'skateboard';
  }

  function buildCard(post) {
    const card = document.createElement('article');
    card.className = 'card';
    card.id = 'post-' + post.id;

    const stage = document.createElement('div');
    stage.className = 'board-stage';
    stage.style.background = post.bg || '#ffffff';

    const deck = Deck.create({
      front: post.front,
      back: post.back,
      layers: 10,
      draggable: true
    });
    stage.appendChild(deck.el);
    card.appendChild(stage);

    const title = document.createElement('h2');
    title.className = 'card-title';
    title.textContent = post.title || 'Untitled deck';
    card.appendChild(title);

    const meta = document.createElement('p');
    meta.className = 'card-meta';
    meta.textContent = (post.author || 'Anonymous') + ' · ' + formatDate(post.created);
    card.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const flip = document.createElement('button');
    flip.type = 'button';
    flip.textContent = 'Flip';
    flip.addEventListener('click', () => deck.flip());

    const save = document.createElement('button');
    save.type = 'button';
    save.textContent = 'Save PNG';
    save.addEventListener('click', () => {
      save.disabled = true;
      Deck.exportPng({ front: post.front, back: post.back, bg: post.bg })
        .then((blob) => Deck.download(blob, slug(post.title) + '.png'))
        .catch((error) => window.alert('Could not create the PNG: ' + error.message))
        .then(() => {
          save.disabled = false;
        });
    });

    actions.append(flip, save);
    card.appendChild(actions);

    return card;
  }

  async function boot() {
    if (Store.mode === 'local') {
      noticeEl.hidden = false;
      noticeEl.textContent =
        'Local mode: posted decks are stored in this browser only, so other visitors will not see them. ' +
        'To share posts publicly, switch to the Supabase backend in js/config.js (see README.md).';
    }

    statusEl.textContent = 'Loading…';

    let posts;
    try {
      posts = await Store.list();
    } catch (error) {
      statusEl.textContent = 'Could not load the gallery: ' + error.message;
      statusEl.classList.add('is-error');
      return;
    }

    posts = posts.filter((post) => post && (post.front || post.back));
    posts.sort((a, b) => new Date(b.created) - new Date(a.created));

    if (!posts.length) {
      statusEl.innerHTML = '';
      statusEl.append('No decks posted yet. ');
      const link = document.createElement('a');
      link.href = 'index.html';
      link.textContent = 'Make the first one.';
      statusEl.appendChild(link);
      return;
    }

    statusEl.textContent = posts.length + (posts.length === 1 ? ' deck' : ' decks');

    const fragment = document.createDocumentFragment();
    posts.forEach((post) => fragment.appendChild(buildCard(post)));
    grid.appendChild(fragment);

    if (highlightId) {
      const posted = document.getElementById('post-' + highlightId);
      if (posted) {
        posted.classList.add('is-new');
        try {
          posted.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch (error) {
          /* older browsers: highlighting alone is enough */
        }
        setTimeout(() => posted.classList.remove('is-new'), 4000);
      }
    }
  }

  boot();
})();
