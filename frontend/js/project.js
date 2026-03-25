/* Project page logic */
const projectId = parseInt(getParam('id'));
let project = null;
let images = [];

async function loadProject() {
  if (!projectId) { location.href = '/'; return; }
  try {
    project = await apiFetch(`/api/projects/${projectId}`);
    renderHeader();
    await loadImages();
  } catch(e) { showToast('Failed to load project: ' + e.message, 'error'); }
}

function renderHeader() {
  document.title = `${project.name} — CV Platform`;
  document.getElementById('proj-title').textContent = project.name;
  document.getElementById('bc-name').textContent = project.name;
  document.getElementById('proj-nav-name').textContent = project.name;
  document.getElementById('proj-desc').textContent = project.description || '';
  document.getElementById('settings-name').value = project.name;
  document.getElementById('settings-desc').value = project.description;
  document.getElementById('classes-input').value = project.class_names;
  document.getElementById('btn-train').href = `/train?id=${projectId}`;
  document.getElementById('btn-infer').href = `/infer?id=${projectId}`;

  const classBadges = document.getElementById('proj-classes-badges');
  const classes = project.class_names ? project.class_names.split(',').map(c => c.trim()).filter(Boolean) : [];
  classBadges.innerHTML = classes.map((c,i) => `<span class="badge badge-${['purple','cyan','amber','green','red'][i%5]}">${esc(c)}</span>`).join('');

  renderClassPreview();
}

function renderClassPreview() {
  const classes = (document.getElementById('classes-input').value || '').split(',').map(c => c.trim()).filter(Boolean);
  document.getElementById('class-preview').innerHTML = classes.map((c,i) =>
    `<span class="badge badge-${['purple','cyan','amber','green','red'][i%5]}">${esc(c)}</span>`
  ).join('');
}

document.getElementById('classes-input').addEventListener('input', renderClassPreview);

async function loadImages() {
  images = await apiFetch(`/api/projects/${projectId}/images`);
  renderImages();
}

function renderImages() {
  const container = document.getElementById('images-container');
  document.getElementById('total-images-badge').textContent = `${images.length} image${images.length !== 1 ? 's' : ''}`;
  document.getElementById('image-count-label').textContent = `Images (${images.length})`;

  if (!images.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🖼️</div><h3>No images yet</h3><p>Upload images to start building your dataset.</p></div>`;
    return;
  }

  container.innerHTML = `<div class="images-grid">${images.map(img => `
    <div class="image-thumb ${img.annotation_count > 0 ? 'annotated' : ''}" id="img-card-${img.id}">
      <img src="/api/images/${img.id}/file" alt="${esc(img.original_filename)}" loading="lazy"/>
      <div class="image-thumb-overlay">
        <div style="display:flex;gap:4px;width:100%;">
          <button class="btn btn-sm btn-primary" style="flex:1;font-size:.7rem;" onclick="goAnnotate(${img.id})">
            ✏️ ${img.annotation_count > 0 ? 'Edit' : 'Annotate'}
          </button>
          <button class="btn btn-sm btn-danger" onclick="deleteImage(${img.id})">🗑</button>
        </div>
      </div>
    </div>
  `).join('')}</div>`;
}

function goAnnotate(imageId) {
  location.href = `/annotate?project=${projectId}&image=${imageId}`;
}

async function deleteImage(imageId) {
  if (!confirm('Delete this image and its annotations?')) return;
  try {
    await apiFetch(`/api/images/${imageId}`, { method: 'DELETE' });
    showToast('Image deleted', 'success');
    await loadImages();
  } catch(e) { showToast('Delete failed: ' + e.message, 'error'); }
}

// Drag & Drop
const dropzone = document.getElementById('dropzone');
dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', e => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  uploadFiles(e.dataTransfer.files);
});

async function uploadFiles(files) {
  if (!files || !files.length) return;
  const prog = document.getElementById('upload-progress');
  const bar = document.getElementById('upload-bar');
  const status = document.getElementById('upload-status');
  prog.style.display = 'block';
  status.textContent = `Uploading ${files.length} file(s)…`;
  bar.style.width = '10%';

  const fd = new FormData();
  for (const f of files) fd.append('files', f);

  try {
    bar.style.width = '50%';
    const uploaded = await fetch(`/api/projects/${projectId}/images`, { method: 'POST', body: fd });
    bar.style.width = '90%';
    if (!uploaded.ok) throw new Error('Upload failed');
    showToast(`${files.length} image(s) uploaded!`, 'success');
    await loadImages();
  } catch(e) {
    showToast('Upload error: ' + e.message, 'error');
  } finally {
    bar.style.width = '100%';
    setTimeout(() => { prog.style.display = 'none'; bar.style.width = '0%'; }, 600);
  }
}

async function saveClasses() {
  const class_names = document.getElementById('classes-input').value.trim();
  try {
    await apiFetch(`/api/projects/${projectId}`, { method: 'PATCH', body: JSON.stringify({ class_names }) });
    project.class_names = class_names;
    renderHeader();
    showToast('Classes saved!', 'success');
  } catch(e) { showToast('Save failed: ' + e.message, 'error'); }
}

async function saveSettings() {
  const name        = document.getElementById('settings-name').value.trim();
  const description = document.getElementById('settings-desc').value.trim();
  if (!name) { showToast('Name is required', 'error'); return; }
  try {
    await apiFetch(`/api/projects/${projectId}`, { method: 'PATCH', body: JSON.stringify({ name, description }) });
    showToast('Settings saved!', 'success');
    project.name = name; project.description = description;
    renderHeader();
  } catch(e) { showToast('Save failed: ' + e.message, 'error'); }
}

async function deleteProject() {
  if (!confirm(`Delete project "${project.name}" and ALL its data?`)) return;
  await apiFetch(`/api/projects/${projectId}`, { method: 'DELETE' });
  location.href = '/';
}

function switchTab(tab) {
  ['images','classes','settings'].forEach(t => {
    document.getElementById(`tab-${t}`).style.display = t === tab ? '' : 'none';
  });
  document.querySelectorAll('.tab-btn').forEach((btn, i) => {
    btn.classList.toggle('active', ['images','classes','settings'][i] === tab);
  });
}

loadProject();
