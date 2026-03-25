/* Annotation page logic — canvas bounding box tool */

const projectId = parseInt(getParam('project'));
let currentImageId = parseInt(getParam('image'));
let project = null;
let allImages = [];
let annotations = []; // {class_id, class_name, x_center, y_center, width, height} normalized
let selectedClassId = 0;
let selectedClassName = '';

// Canvas drawing state
const baseImg  = document.getElementById('base-img');
const canvas   = document.getElementById('annotation-canvas');
const ctx      = canvas.getContext('2d');
let isDrawing  = false;
let startX, startY;
let imgW, imgH; // natural dimensions
let hoveredAnnIndex = -1;

const CLASS_COLORS = ['#7c3aed','#06b6d4','#f59e0b','#ef4444','#22c55e','#f97316','#ec4899','#14b8a6'];

async function init() {
  project = await apiFetch(`/api/projects/${projectId}`);
  allImages = await apiFetch(`/api/projects/${projectId}/images`);

  document.getElementById('back-link').href = `/project?id=${projectId}`;
  renderClasses();
  await loadImage(currentImageId);
}

function renderClasses() {
  const classes = project.class_names ? project.class_names.split(',').map(c => c.trim()).filter(Boolean) : [];
  if (!classes.length) classes.push('object');
  const list = document.getElementById('class-list');
  list.innerHTML = classes.map((c, i) => `
    <div class="class-pill ${i === selectedClassId ? 'selected' : ''}"
         id="class-pill-${i}"
         onclick="selectClass(${i}, '${esc(c)}')"
         style="color:${CLASS_COLORS[i % CLASS_COLORS.length]};">
      <span style="width:10px;height:10px;border-radius:50%;background:${CLASS_COLORS[i % CLASS_COLORS.length]};flex-shrink:0;"></span>
      ${esc(c)}
    </div>`).join('');
  // Auto-select first
  if (classes.length) selectClass(0, classes[0]);
}

function selectClass(id, name) {
  selectedClassId = id;
  selectedClassName = name;
  document.querySelectorAll('.class-pill').forEach((el, i) => el.classList.toggle('selected', i === id));
}

async function loadImage(imageId) {
  currentImageId = imageId;
  const idx = allImages.findIndex(i => i.id === imageId);
  document.getElementById('img-index').textContent = `${idx + 1} / ${allImages.length}`;
  const imgData = allImages[idx];
  document.getElementById('img-name').textContent = imgData?.original_filename || '';

  baseImg.src = `/api/images/${imageId}/file`;
  await new Promise(r => { baseImg.onload = r; });
  imgW = baseImg.naturalWidth;
  imgH = baseImg.naturalHeight;

  // Scale to fit display
  const maxW = Math.min(window.innerWidth - 280, 1200);
  const maxH = window.innerHeight - 80;
  const scale = Math.min(maxW / imgW, maxH / imgH, 1);
  const dW = Math.round(imgW * scale);
  const dH = Math.round(imgH * scale);

  baseImg.style.width  = dW + 'px';
  baseImg.style.height = dH + 'px';
  canvas.width  = dW;
  canvas.height = dH;
  canvas.style.width  = dW + 'px';
  canvas.style.height = dH + 'px';

  annotations = await apiFetch(`/api/images/${imageId}/annotations`);
  redraw();
  renderAnnList();
}

function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  annotations.forEach((ann, i) => drawBox(ann, i));
}

function drawBox(ann, index) {
  const dW = canvas.width, dH = canvas.height;
  const x = (ann.x_center - ann.width / 2) * dW;
  const y = (ann.y_center - ann.height / 2) * dH;
  const w = ann.width * dW;
  const h = ann.height * dH;
  const color = CLASS_COLORS[ann.class_id % CLASS_COLORS.length];
  const isHovered = index === hoveredAnnIndex;

  ctx.strokeStyle = color;
  ctx.lineWidth = isHovered ? 3 : 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = color + '28';
  ctx.fillRect(x, y, w, h);

  // Label background
  const label = ann.class_name;
  ctx.font = '11px Inter, sans-serif';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = color;
  ctx.fillRect(x, y - 18, tw + 10, 18);
  ctx.fillStyle = '#fff';
  ctx.fillText(label, x + 5, y - 5);
}

// Mouse drawing
canvas.addEventListener('mousedown', e => {
  const r = canvas.getBoundingClientRect();
  startX = e.clientX - r.left;
  startY = e.clientY - r.top;
  isDrawing = true;
});

canvas.addEventListener('mousemove', e => {
  if (!isDrawing) return;
  const r = canvas.getBoundingClientRect();
  const cx = e.clientX - r.left;
  const cy = e.clientY - r.top;
  redraw();
  // Draw current box
  ctx.strokeStyle = CLASS_COLORS[selectedClassId % CLASS_COLORS.length];
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 3]);
  ctx.strokeRect(startX, startY, cx - startX, cy - startY);
  ctx.setLineDash([]);
});

canvas.addEventListener('mouseup', e => {
  if (!isDrawing) return;
  isDrawing = false;
  const r  = canvas.getBoundingClientRect();
  const ex = e.clientX - r.left;
  const ey = e.clientY - r.top;
  const dW = canvas.width, dH = canvas.height;

  const x1 = Math.min(startX, ex), y1 = Math.min(startY, ey);
  const bw  = Math.abs(ex - startX), bh = Math.abs(ey - startY);

  if (bw < 5 || bh < 5) { redraw(); return; } // too small

  annotations.push({
    class_id: selectedClassId,
    class_name: selectedClassName,
    x_center: (x1 + bw / 2) / dW,
    y_center: (y1 + bh / 2) / dH,
    width:    bw / dW,
    height:   bh / dH,
  });
  redraw();
  renderAnnList();
});

function renderAnnList() {
  document.getElementById('ann-count').textContent = annotations.length;
  const list = document.getElementById('ann-list');
  list.innerHTML = annotations.map((a, i) => `
    <div class="ann-item" id="ann-item-${i}"
         onmouseenter="hoverAnn(${i})" onmouseleave="unhoverAnn()">
      <span style="color:${CLASS_COLORS[a.class_id % CLASS_COLORS.length]};font-weight:600;">${esc(a.class_name)}</span>
      <button class="del-ann-btn" onclick="deleteAnn(${i})">🗑</button>
    </div>`).join('');
}

function hoverAnn(i) {
  hoveredAnnIndex = i;
  redraw();
  document.querySelectorAll('.ann-item').forEach((el, j) => el.classList.toggle('hovered', j === i));
}
function unhoverAnn() {
  hoveredAnnIndex = -1;
  redraw();
  document.querySelectorAll('.ann-item').forEach(el => el.classList.remove('hovered'));
}

function deleteAnn(i) {
  annotations.splice(i, 1);
  redraw();
  renderAnnList();
}

function clearAll() {
  if (!annotations.length || confirm('Remove all annotations from this image?')) {
    annotations = [];
    redraw();
    renderAnnList();
  }
}

async function saveAnnotations() {
  try {
    await apiFetch(`/api/images/${currentImageId}/annotations`, {
      method: 'POST',
      body: JSON.stringify({ annotations }),
    });
    showToast('Annotations saved!', 'success');
  } catch(e) { showToast('Save failed: ' + e.message, 'error'); }
}

async function navigate(dir) {
  const idx = allImages.findIndex(i => i.id === currentImageId);
  const next = idx + dir;
  if (next < 0 || next >= allImages.length) return;
  await saveAnnotations();
  history.pushState({}, '', `/annotate?project=${projectId}&image=${allImages[next].id}`);
  await loadImage(allImages[next].id);
}

// Keyboard shortcut
document.addEventListener('keydown', async e => {
  if (e.key === 's') await saveAnnotations();
  if (e.key === 'ArrowRight') await navigate(1);
  if (e.key === 'ArrowLeft') await navigate(-1);
});

init().catch(e => showToast(e.message, 'error'));
