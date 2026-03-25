/* Training page logic */
const projectId = parseInt(getParam('id'));
let project = null;
let pollInterval = null;
let activeJobId = null;

async function init() {
  project = await apiFetch(`/api/projects/${projectId}`);
  document.title = `Train — ${project.name}`;
  document.getElementById('proj-link').href = `/project?id=${projectId}`;
  document.getElementById('proj-link').textContent = project.name;
  document.getElementById('bc-proj').href  = `/project?id=${projectId}`;
  document.getElementById('bc-proj').textContent = project.name;
  document.getElementById('proj-subtitle').textContent = `Training a YOLOv8 model for: ${project.name}`;

  // Dataset summary
  const classes = project.class_names ? project.class_names.split(',').map(c=>c.trim()).filter(Boolean) : [];
  document.getElementById('dataset-summary').innerHTML = `
    <strong>${project.image_count}</strong> images &nbsp;·&nbsp;
    <strong>${project.annotation_count}</strong> annotations &nbsp;·&nbsp;
    <strong>${classes.length}</strong> class${classes.length !== 1 ? 'es' : ''}
    ${classes.length ? ` (${classes.map(c=>`<code>${esc(c)}</code>`).join(', ')})` : ''}`;

  await loadJobs();
}

async function startTraining() {
  const epochs     = parseInt(document.getElementById('epochs-input').value) || 10;
  const batch_size = parseInt(document.getElementById('batch-input').value) || 16;
  const imgsz      = parseInt(document.getElementById('imgsz-input').value) || 640;

  const btn = document.getElementById('train-btn');
  btn.disabled = true; btn.textContent = '⏳ Starting…';

  try {
    const job = await apiFetch(`/api/projects/${projectId}/train`, {
      method: 'POST',
      body: JSON.stringify({ epochs, batch_size, imgsz }),
    });
    showToast('Training started!', 'success');
    activeJobId = job.id;
    startPolling(job.id);
    await loadJobs();
  } catch(e) {
    showToast('Failed: ' + e.message, 'error');
    btn.disabled = false; btn.textContent = '⚡ Start Training';
  }
}

function startPolling(jobId) {
  clearInterval(pollInterval);
  pollInterval = setInterval(() => pollJob(jobId), 3000);
  pollJob(jobId);
}

async function pollJob(jobId) {
  try {
    const job = await apiFetch(`/api/training/jobs/${jobId}`);
    updateActiveJobCard(job);
    if (job.status === 'completed' || job.status === 'failed') {
      clearInterval(pollInterval);
      await loadJobs();
      document.getElementById('train-btn').disabled = false;
      document.getElementById('train-btn').textContent = '⚡ Start Training';
      if (job.status === 'completed') showToast(`Training complete! mAP50: ${fmtPct(job.map50)}`, 'success');
      if (job.status === 'failed') showToast('Training failed: ' + (job.error_message || 'Unknown error'), 'error');
    }
  } catch(e) { /* ignore poll errors */ }
}

function updateActiveJobCard(job) {
  const card = document.getElementById('active-job-card');
  card.style.display = '';
  const badge = document.getElementById('job-status-badge');
  const text  = document.getElementById('job-status-text');
  const bar   = document.getElementById('job-progress-bar');
  const log   = document.getElementById('job-log');

  const statusMap = { pending: 'badge-amber', running: 'badge-cyan', completed: 'badge-green', failed: 'badge-red' };
  badge.className = `badge ${statusMap[job.status] || 'badge-purple'}`;
  badge.textContent = job.status.charAt(0).toUpperCase() + job.status.slice(1);

  if (job.status === 'pending')   { bar.style.width = '10%'; text.textContent = 'Preparing dataset…'; }
  if (job.status === 'running')   { bar.style.width = '60%'; text.textContent = `Training… (${job.epochs} epochs)`; }
  if (job.status === 'completed') { bar.style.width = '100%'; text.textContent = 'Training complete!'; }
  if (job.status === 'failed')    { bar.style.width = '100%'; text.textContent = 'Training failed'; bar.style.background = 'var(--red-500)'; }

  log.textContent = job.log_output || job.error_message || '…';
}

async function loadJobs() {
  const jobs = await apiFetch(`/api/projects/${projectId}/train/jobs`);
  const container = document.getElementById('jobs-list');

  // Check if any job is running
  const running = jobs.find(j => j.status === 'running' || j.status === 'pending');
  if (running && !pollInterval) {
    activeJobId = running.id;
    document.getElementById('train-btn').disabled = true;
    startPolling(running.id);
  }

  if (!jobs.length) {
    container.innerHTML = `<div class="empty-state" style="padding:2rem 0;"><div class="empty-state-icon">🏋️</div><p>No training jobs yet.</p></div>`;
    return;
  }

  const statusBadge = j => {
    const m = { pending:'badge-amber', running:'badge-cyan', completed:'badge-green', failed:'badge-red' };
    return `<span class="badge ${m[j.status]}">${j.status}</span>`;
  };

  container.innerHTML = `<table class="data-table">
    <thead><tr>
      <th>ID</th><th>Status</th><th>Epochs</th><th>mAP50</th><th>Created</th>
    </tr></thead>
    <tbody>${jobs.map(j => `<tr>
      <td><code>#${j.id}</code></td>
      <td>${statusBadge(j)}</td>
      <td>${j.epochs}</td>
      <td>${j.map50 != null ? fmtPct(j.map50) : '—'}</td>
      <td style="color:var(--text-muted);font-size:.8rem;">${new Date(j.created_at).toLocaleString()}</td>
    </tr>`).join('')}</tbody>
  </table>`;
}

init().catch(e => showToast(e.message, 'error'));
