/* Dashboard page logic */

let projects = [];

async function loadDashboard() {
  try {
    projects = await apiFetch('/api/projects');
    renderStats();
    renderProjects();
  } catch(e) {
    showToast('Failed to load projects: ' + e.message, 'error');
  }
}

function renderStats() {
  const totalImages = projects.reduce((s, p) => s + (p.image_count || 0), 0);
  const totalAnns   = projects.reduce((s, p) => s + (p.annotation_count || 0), 0);
  // count projects that have at least one trained model (we'll approximate from annotation count > 0)
  document.getElementById('stat-projects').textContent    = fmtNum(projects.length);
  document.getElementById('stat-images').textContent      = fmtNum(totalImages);
  document.getElementById('stat-annotations').textContent = fmtNum(totalAnns);
  document.getElementById('stat-models').textContent      = '—';
}

function renderProjects() {
  const container = document.getElementById('projects-container');
  if (!projects.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🔭</div>
        <h3>No projects yet</h3>
        <p>Create your first project to start building a computer vision dataset.</p>
      </div>`;
    return;
  }

  const taskIcons = {
    object_detection: '📦',
    classification:   '🏷️',
    segmentation:     '✂️',
  };

  container.innerHTML = `<div class="projects-grid">${projects.map(p => `
    <a class="project-card" href="/project?id=${p.id}">
      <div style="display:flex;align-items:center;gap:.5rem;margin-bottom:.75rem;">
        <span style="font-size:1.5rem;">${taskIcons[p.task_type] || '📦'}</span>
        <div>
          <div class="project-card-title">${esc(p.name)}</div>
          <div style="font-size:.75rem;color:var(--text-muted);">${new Date(p.created_at).toLocaleDateString()}</div>
        </div>
        <button class="btn-icon" title="Delete Project" style="margin-left:auto;" onclick="event.preventDefault();deleteProject(${p.id})">🗑</button>
      </div>
      <div class="project-card-desc">${esc(p.description) || '<span style="color:var(--text-muted)">No description</span>'}</div>
      <div class="project-card-meta">
        <span class="badge badge-purple">${fmtNum(p.image_count)} images</span>
        <span class="badge badge-cyan">${fmtNum(p.annotation_count)} annotations</span>
        ${p.class_names ? `<span class="badge badge-amber">${p.class_names.split(',').length} classes</span>` : ''}
      </div>
    </a>
  `).join('')}</div>`;
}

async function deleteProject(id) {
  if (!confirm('Delete this project and all its images?')) return;
  try {
    await apiFetch(`/api/projects/${id}`, { method: 'DELETE' });
    showToast('Project deleted', 'success');
    await loadDashboard();
  } catch(e) {
    showToast('Delete failed: ' + e.message, 'error');
  }
}

function openCreateModal() {
  document.getElementById('create-modal').classList.add('open');
  document.getElementById('proj-name').focus();
}
function closeCreateModal() {
  document.getElementById('create-modal').classList.remove('open');
}

async function createProject() {
  const name        = document.getElementById('proj-name').value.trim();
  const description = document.getElementById('proj-desc').value.trim();
  const class_names = document.getElementById('proj-classes').value.trim();
  const task_type   = document.getElementById('proj-task').value;

  if (!name) { showToast('Project name is required', 'error'); return; }

  const btn = document.getElementById('create-btn');
  btn.disabled = true; btn.textContent = 'Creating…';

  try {
    const p = await apiFetch('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ name, description, class_names, task_type }),
    });
    showToast(`Project "${p.name}" created!`, 'success');
    closeCreateModal();
    window.location.href = `/project?id=${p.id}`;
  } catch(e) {
    showToast('Failed: ' + e.message, 'error');
    btn.disabled = false; btn.textContent = 'Create Project';
  }
}

// Close modal on backdrop click
document.getElementById('create-modal').addEventListener('click', function(e) {
  if (e.target === this) closeCreateModal();
});

// Enter to submit
document.getElementById('proj-name').addEventListener('keydown', e => { if (e.key === 'Enter') createProject(); });

loadDashboard();
