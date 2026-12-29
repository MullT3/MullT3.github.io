let projectData = [];
let images = [];
let viewerIndex = 0;
let currentIndex = 0;

const gallery = document.getElementById('gallery');

const viewer = document.getElementById('project-viewer');
const viewerScroll = document.getElementById('viewer-scroll');
const viewerCounter = document.getElementById('viewer-counter');

const viewerLeft = document.getElementById('viewer-left');
const viewerRight = document.getElementById('viewer-right');
const viewerCaption = document.getElementById('viewer-caption');
let currentProject;
let slideCaptions = [];
let lastWheel = 0;

const fullscreen = document.getElementById('fullscreen-viewer');
const fsImg = document.getElementById('fullscreen-img');

// ==========================
// LOAD DATA (PRELOAD SUPPORT)
// ==========================
if (window.projectsCache) {
  projectData = window.projectsCache;
  initGallery(projectData);
} else {
  fetch('/projects.json')
    .then(res => res.json())
    .then(data => {
      projectData = data;
      initGallery(data);
    });
}

// ==========================
// BUILD GALLERY
// ==========================
function initGallery(data) {
  // Two columns, like a magazine: features on the left, smaller stories on the right
  const main = document.createElement('div');
  const side = document.createElement('div');
  main.className = 'column';
  side.className = 'column';
  gallery.append(main, side);

  data.forEach((p, i) => {
    const item = document.createElement('div');
    item.className = 'gallery-item';
    item.style.order = i;   // keeps your order on phones

    item.innerHTML = `
      <div class="frame"><img src="${p.folder + p.images[0]}" alt="${p.title}"></div>
      <div class="overlay">
        <div class="title">${p.title}</div>
        <div class="subtitle">${p.desc}</div>
        ${p.role ? `<div class="subtitle">${p.role}</div>` : ''}
        <div class="subtitle">${p.date}</div>
      </div>
    `;

    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.onclick = () => openProject(i);
    item.onkeydown = (e) => { if (e.key === 'Enter') openProject(i); };

    (p.size === 'small' ? side : main).appendChild(item);
  });
  drift();
}

// ==========================
// SCROLL: the shorter column moves at its own pace, and both finish together
// ==========================
function drift() {
  const columns = [...gallery.querySelectorAll('.column')];
  const still = window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 699px)').matches;
  const rect = gallery.getBoundingClientRect();
  const travel = rect.height - window.innerHeight;
  const progress = travel > 0 ? Math.min(1, Math.max(0, -rect.top / travel)) : 0;
  const tallest = Math.max(...columns.map(c => c.offsetHeight));
  columns.forEach(c => {
    c.style.translate = still ? 'none' : `0 ${progress * (tallest - c.offsetHeight)}px`;
  });
}

// ==========================
// OPEN PROJECT (WITH PRELOAD)
// ==========================
function openProject(i) {
  const p = projectData[i];
  currentProject = p;
  viewerScroll.innerHTML = '';

  const preloadImages = [];

  const slides = p.images.map((file, idx) => ({ src: p.folder + file, caption: p.captions && p.captions[idx] }));
  if (p.sketches && p.sketches.length) {
    slides.splice(1, 0, { sketches: p.sketches.map(f => p.folder + f), caption: 'Design sketches' });
  }
  slideCaptions = slides.map(s => s.caption);

  slides.forEach((slide, idx) => {
    const src = slide.src || blankSheet().toDataURL();

    // 🔥 PRELOAD
    const preload = new Image();
    preload.src = src;
    preloadImages.push(preload);

    // DISPLAY
    const img = document.createElement('img');
    img.src = src;
    img.alt = slide.caption || p.title;
    if (slide.sketches) img.className = 'sheet';
    if (slide.sketches) montage(slide.sketches).then(url => { img.src = url; });
    img.onload = () => { if (idx === viewerIndex) centre('auto'); };

    img.onclick = (e) => {
      const rect = img.getBoundingClientRect();
      const x = e.clientX - rect.left;

      if (x < rect.width * 0.3) prevViewer();
      else if (x > rect.width * 0.7) nextViewer();
      else openFullscreen(idx);
    };

    viewerScroll.appendChild(img);
  });

  images = viewerScroll.querySelectorAll('img');
  viewerIndex = 0;
  updateCounter();

  viewer.classList.add('active');

  requestAnimationFrame(() => centre('auto'));
}

function centre(behavior) {
  viewerScroll.scrollTo({ left: viewerIndex * viewerScroll.clientWidth, behavior });
}

// ==========================
// SKETCH MONTAGE
// ==========================
function blankSheet() {
  const c = document.createElement('canvas');
  // same shape as the screen (less room for the counter and caption)
  const k = Math.min(2, 2800 / window.innerWidth);
  c.width = Math.round(window.innerWidth * k);
  c.height = Math.round((window.innerHeight - 120) * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

// Crops the blank paper from around a scan
function trim(im) {
  const k = Math.min(1, 1400 / Math.max(im.width, im.height));
  const c = document.createElement('canvas');
  c.width = Math.round(im.width * k);
  c.height = Math.round(im.height * k);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, 0, 0, c.width, c.height);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      const i = (y * c.width + x) * 4;
      if (data[i] + data[i + 1] + data[i + 2] < 600) {   // a pencil or ink mark
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
  }
  if (x1 <= x0 || y1 <= y0) return c;
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 16;
  out.height = y1 - y0 + 16;
  const o = out.getContext('2d');
  o.fillStyle = '#fff';
  o.fillRect(0, 0, out.width, out.height);
  o.drawImage(c, x0 - 8, y0 - 8, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// Scatters the sketches across one sheet
async function montage(files) {
  const loaded = await Promise.all(files.map(src => new Promise(done => {
    const im = new Image();
    im.onload = () => done(im);
    im.onerror = () => { console.warn('Sketch not found:', src); done(null); };
    im.src = src;
  })));
  const list = loaded.filter(Boolean);
  const sheet = blankSheet();
  const g = sheet.getContext('2d');
  // Fixed "random" numbers, so the layout is the same on every visit
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // Rows that each run the full width, so the whole screen is used
  const items = list.map(trim);
  const rows = Math.max(1, Math.min(items.length, Math.round(Math.sqrt(items.length * sheet.height / sheet.width * 1.5))));
  const SIZES = [1.4, 0.8, 1.05, 0.7, 1.25, 0.9, 0.75];   // some large, some small
  const boxes = [];
  let n = 0;
  for (let r = 0; r < rows; r++) {
    const count = Math.ceil((items.length - n) / (rows - r));
    const row = items.slice(n, n + count);
    const weights = row.map((im, j) => SIZES[(n + j) % SIZES.length]);
    const sum = weights.reduce((a, b) => a + b, 0);
    const rowH = sheet.height / rows;
    let left = 0;
    row.forEach((im, j) => {
      const cellW = sheet.width * weights[j] / sum;
      // kept inside its own space, with some breathing room
      const k = Math.min(cellW / im.width, rowH / im.height) * (0.62 + 0.22 * weights[j]);
      const w = Math.min(im.width * k, sheet.width * 0.6), h = w * im.height / im.width;
      const x = left + (cellW - w) / 2 + (rand() - 0.5) * cellW * 0.14;
      const y = r * rowH + (rowH - h) / 2 + (rand() - 0.5) * rowH * 0.2;
      boxes.push({ im, w, h,
        x: Math.min(Math.max(x, 20), sheet.width - w - 20),
        y: Math.min(Math.max(y, 20), sheet.height - h - 20),
        angle: (rand() - 0.5) * 0.14 });
      left += cellW;
    });
    n += count;
  }

  boxes.forEach(({ im, x, y, w, h, angle }) => {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(angle);
    g.globalCompositeOperation = 'multiply';        // white paper disappears
    g.filter = 'brightness(1.04) contrast(1.15)';
    g.drawImage(im, -w / 2, -h / 2, w, h);
    g.restore();
  });
  return sheet.toDataURL('image/jpeg', 0.92);
}

// ==========================
// VIEWER NAV
// ==========================
function nextViewer() {
  viewerIndex = (viewerIndex + 1) % images.length;
  centre('smooth');
  updateCounter();
}

function prevViewer() {
  viewerIndex = (viewerIndex - 1 + images.length) % images.length;
  centre('smooth');
  updateCounter();
}

function updateCounter() {
  viewerCounter.textContent = `${viewerIndex + 1} / ${images.length}`;
  const p = currentProject;
  const caption = slideCaptions[viewerIndex];
  viewerCaption.textContent = [p.title, caption].filter(Boolean).join(' · ');
}

// ==========================
// FULLSCREEN
// ==========================
function openFullscreen(i) {
  currentIndex = i;
  fsImg.src = images[i].src;
  fullscreen.classList.add('active');
}

function next() {
  currentIndex = (currentIndex + 1) % images.length;
  fsImg.src = images[currentIndex].src;
}

function prev() {
  currentIndex = (currentIndex - 1 + images.length) % images.length;
  fsImg.src = images[currentIndex].src;
}

// ==========================
// WHEEL, SWIPE AND KEYBOARD
// ==========================
function step(dir) {
  if (fullscreen.classList.contains('active')) dir > 0 ? next() : prev();
  else if (viewer.classList.contains('active')) dir > 0 ? nextViewer() : prevViewer();
}

[viewer, fullscreen].forEach(el => {
  // One image per scroll gesture
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) > 10 && Date.now() - lastWheel > 450) {
      lastWheel = Date.now();
      step(d);
    }
  }, { passive: false });

  let startX = 0;
  el.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) step(-dx);
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'Escape') {
    if (fullscreen.classList.contains('active')) fullscreen.classList.remove('active');
    else viewer.classList.remove('active');
  }
});

window.addEventListener('resize', () => {
  if (viewer.classList.contains('active')) centre('auto');
});

// ==========================
// CLICK ZONES
// ==========================
viewerLeft.onclick = prevViewer;
viewerRight.onclick = nextViewer;

// ==========================
// CLOSE HANDLERS
// ==========================
fullscreen.onclick = (e) => {
  if (e.target === fullscreen) fullscreen.classList.remove('active');
};

document.getElementById('fs-close').onclick = () => {
  fullscreen.classList.remove('active');
};

document.getElementById('viewer-close').onclick = () => {
  viewer.classList.remove('active');
};

window.addEventListener('scroll', drift, { passive: true, capture: true });
window.addEventListener('resize', drift);
window.addEventListener('load', drift);

// Deters casual saving only; it can't stop screenshots
['contextmenu', 'dragstart'].forEach(type =>
  document.addEventListener(type, e => {
    if (e.target.tagName === 'IMG') e.preventDefault();
  })
);
