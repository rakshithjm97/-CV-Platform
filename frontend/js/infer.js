/* Inference page logic */
const projectId = parseInt(getParam('id'));
let project = null;

const CLASS_COLORS = ['#7c3aed','#06b6d4','#f59e0b','#ef4444','#22c55e','#f97316','#ec4899','#14b8a6'];

async function init() {
  project = await apiFetch(`/api/projects/${projectId}`);
  document.title = `Test — ${project.name}`;
  document.getElementById('proj-link').href = `/project?id=${projectId}`;
  document.getElementById('proj-link').textContent = project.name;
  document.getElementById('bc-proj').href  = `/project?id=${projectId}`;
  document.getElementById('bc-proj').textContent = project.name;
  document.getElementById('proj-subtitle').textContent = `Testing trained model for: ${project.name}`;
}

// Drag & drop on infer dropzone
const dropzone = document.getElementById('infer-dropzone');
dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', e => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) runInference(file);
});

async function runInference(file) {
  if (!file) return;

  // Show status
  document.getElementById('infer-status').style.display = '';
  document.getElementById('infer-status-text').textContent = 'Running inference…';
  document.getElementById('result-img-card').style.display = 'none';
  document.getElementById('det-count').textContent = '0 objects';
  document.getElementById('detections-body').innerHTML = `<div class="empty-state" style="padding:1.5rem 0;"><div class="spinner"></div><p style="margin-top:.5rem;">Analyzing image…</p></div>`;
  document.getElementById('infer-meta').style.display = 'none';

  const fd = new FormData();
  fd.append('file', file);

  try {
    const result = await fetch(`/api/projects/${projectId}/infer`, { method: 'POST', body: fd });
    if (!result.ok) {
      const err = await result.json();
      throw new Error(err.detail || 'Inference failed');
    }
    const data = await result.json();
    renderResults(data);
  } catch(e) {
    showToast('Inference failed: ' + e.message, 'error');
    document.getElementById('infer-status').style.display = 'none';
    document.getElementById('detections-body').innerHTML = `
      <div class="empty-state" style="padding:2rem 0;">
        <div class="empty-state-icon">❌</div>
        <h3>Inference Failed</h3>
        <p>${esc(e.message)}</p>
      </div>`;
  }
}

function renderResults(data) {
  document.getElementById('infer-status').style.display = 'none';

  // Result image
  document.getElementById('result-img').src = data.result_image_url;
  document.getElementById('result-img-card').style.display = '';

  // Meta
  const meta = document.getElementById('infer-meta');
  meta.style.display = 'flex';
  meta.innerHTML = `
    <span class="badge badge-cyan">⏱ ${data.inference_time_ms.toFixed(0)} ms</span>
    <span class="badge badge-purple">🔍 ${data.detections.length} detection${data.detections.length !== 1 ? 's' : ''}</span>`;

  // Detections count badge
  document.getElementById('det-count').textContent = `${data.detections.length} object${data.detections.length !== 1 ? 's' : ''}`;

  const body = document.getElementById('detections-body');
  if (!data.detections.length) {
    body.innerHTML = `<div class="empty-state" style="padding:2rem 0;"><div class="empty-state-icon">🕵️</div><h3>No detections</h3><p>Model found no objects in this image.</p></div>`;
    return;
  }

  body.innerHTML = data.detections.map((det, i) => {
    const color = CLASS_COLORS[det.class_id % CLASS_COLORS.length];
    const confPct = Math.round(det.confidence * 100);
    return `<div class="det-row">
      <div class="det-color-dot" style="background:${color};"></div>
      <div style="flex:0 0 100px;font-weight:600;font-size:.875rem;">${esc(det.class_name)}</div>
      <div class="conf-bar-wrap">
        <div class="conf-bar" style="width:${confPct}%;background:${color};"></div>
      </div>
      <div style="font-size:.8rem;color:var(--text-secondary);width:42px;text-align:right;">${confPct}%</div>
      <div style="font-size:.72rem;color:var(--text-muted);white-space:nowrap;">
        [${Math.round(det.x1)},${Math.round(det.y1)}]
      </div>
    </div>`;
  }).join('');
}

init().catch(e => showToast(e.message, 'error'));
