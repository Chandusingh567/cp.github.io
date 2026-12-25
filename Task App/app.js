/* ============================================================
   DayFlow — Offline-First Daily Task Tracker
   Vanilla JS, zero dependencies, permanent localStorage persistence
   ============================================================ */

(() => {
  'use strict';

  // -------------------- Constants --------------------
  const STORAGE_KEY = 'daily_tracker_tasks_v1';
  const THEME_KEY = 'daily_tracker_theme';
  const BACKUP_VERSION = 1;

  const CATEGORIES = [
    { name: 'Personal Work', dotVar: 'var(--cat-personal-dot)' },
    { name: 'Practice', dotVar: 'var(--cat-practice-dot)' },
    { name: 'Study', dotVar: 'var(--cat-study-dot)' },
    { name: 'Create', dotVar: 'var(--cat-create-dot)' },
  ];

  const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);
  const VALID_PRIORITIES = ['', 'low', 'medium', 'high'];

  // -------------------- State --------------------
  let tasksByDate = loadAllTasks();
  let selectedDate = getTodayKey();
  let activeView = 'tasks';          // 'tasks' | 'history' | 'settings'
  let activeStatusTab = 'pending';   // 'pending' | 'completed' | 'all'
  let activeCategoryFilter = 'All';  // 'All' | CATEGORY_NAMES
  let formSelectedCategory = CATEGORY_NAMES[0];
  let formSelectedPriority = '';
  let deferredInstallPrompt = null;
  let pendingImportData = null;
  let confirmCallback = null;
  let toastTimer = null;
  let lastToggledId = null;

  // -------------------- DOM References --------------------
  const dom = {
    metaThemeColor: document.getElementById('meta-theme-color'),
    headerSubtitle: document.getElementById('header-subtitle'),
    btnInstallHeader: document.getElementById('btn-install-header'),
    btnThemeToggle: document.getElementById('btn-theme-toggle'),

    views: {
      tasks: document.getElementById('view-tasks'),
      history: document.getElementById('view-history'),
      settings: document.getElementById('view-settings'),
    },
    navItems: document.querySelectorAll('.bottom-nav-item'),
    btnFabAdd: document.getElementById('btn-fab-add'),

    // Date navigation
    btnPrevDay: document.getElementById('btn-prev-day'),
    btnNextDay: document.getElementById('btn-next-day'),
    datePickerInput: document.getElementById('date-picker-input'),
    dateRelativeLabel: document.getElementById('date-relative-label'),
    dateDisplayLabel: document.getElementById('date-display-label'),
    todayBanner: document.getElementById('today-banner'),
    todayBannerText: document.getElementById('today-banner-text'),
    btnGoToday: document.getElementById('btn-go-today'),

    // Progress
    progressSummary: document.getElementById('progress-summary'),
    progressPercent: document.getElementById('progress-percent'),
    progressTrack: document.getElementById('progress-track'),
    progressFill: document.getElementById('progress-fill'),
    progressCats: document.getElementById('progress-cats'),

    // Filters & tabs
    categoryFilterBar: document.getElementById('category-filter-bar'),
    statusTabs: document.querySelectorAll('.status-tab'),
    countPending: document.getElementById('count-pending'),
    countCompleted: document.getElementById('count-completed'),
    countAll: document.getElementById('count-all'),
    taskListsContainer: document.getElementById('task-lists-container'),

    // History
    statTotalDays: document.getElementById('stat-total-days'),
    statTotalDone: document.getElementById('stat-total-done'),
    statTotalPending: document.getElementById('stat-total-pending'),
    historyList: document.getElementById('history-list'),

    // Settings
    installStatusText: document.getElementById('install-status-text'),
    btnInstallSettings: document.getElementById('btn-install-settings'),
    btnInstallSettingsLabel: document.getElementById('btn-install-settings-label'),
    installHint: document.getElementById('install-hint'),
    toggleDarkMode: document.getElementById('toggle-dark-mode'),
    storageSummary: document.getElementById('storage-summary'),
    btnExportJson: document.getElementById('btn-export-json'),
    btnImportJson: document.getElementById('btn-import-json'),
    importFileInput: document.getElementById('import-file-input'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    networkStatusPill: document.getElementById('network-status-pill'),
    swStatusText: document.getElementById('sw-status-text'),
    storageSizeText: document.getElementById('storage-size-text'),
    btnClearAll: document.getElementById('btn-clear-all'),

    // Task modal
    taskModal: document.getElementById('task-modal'),
    taskModalTitle: document.getElementById('task-modal-title'),
    taskModalDate: document.getElementById('task-modal-date'),
    btnCloseTaskModal: document.getElementById('btn-close-task-modal'),
    taskForm: document.getElementById('task-form'),
    taskEditId: document.getElementById('task-edit-id'),
    taskTitleInput: document.getElementById('task-title-input'),
    taskTitleError: document.getElementById('task-title-error'),
    categoryPicker: document.getElementById('category-picker'),
    priorityPicker: document.getElementById('priority-picker'),
    taskNoteInput: document.getElementById('task-note-input'),
    btnCancelTask: document.getElementById('btn-cancel-task'),
    btnSaveTask: document.getElementById('btn-save-task'),

    // Confirm modal
    confirmModal: document.getElementById('confirm-modal'),
    confirmTitle: document.getElementById('confirm-title'),
    confirmMessage: document.getElementById('confirm-message'),
    btnConfirmCancel: document.getElementById('btn-confirm-cancel'),
    btnConfirmOk: document.getElementById('btn-confirm-ok'),

    // Import modal
    importModal: document.getElementById('import-modal'),
    importMessage: document.getElementById('import-message'),
    btnImportMerge: document.getElementById('btn-import-merge'),
    btnImportReplace: document.getElementById('btn-import-replace'),
    btnImportCancel: document.getElementById('btn-import-cancel'),

    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    toastAction: document.getElementById('toast-action'),
  };

  // -------------------- Date Helpers (Local Timezone) --------------------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateKey(dateObj) {
    return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
  }

  function parseDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function isValidDateKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const d = parseDateKey(key);
    return !Number.isNaN(d.getTime()) && toDateKey(d) === key;
  }

  function getTodayKey() {
    return toDateKey(new Date());
  }

  function shiftDateKey(dateKey, deltaDays) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + deltaDays);
    return toDateKey(d);
  }

  function diffDaysFromToday(dateKey) {
    const target = parseDateKey(dateKey);
    const today = parseDateKey(getTodayKey());
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
  }

  function formatRelativeLabel(dateKey) {
    const diff = diffDaysFromToday(dateKey);
    if (diff === 0) return 'Today';
    if (diff === -1) return 'Yesterday';
    if (diff === 1) return 'Tomorrow';
    if (diff < -1 && diff >= -7) return `${Math.abs(diff)} days ago`;
    if (diff > 1 && diff <= 7) return `In ${diff} days`;
    return diff < 0 ? 'Past Record' : 'Upcoming';
  }

  function formatDateDisplay(dateKey) {
    const d = parseDateKey(dateKey);
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  function formatCompletedTime(isoString, taskDateKey) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const timeStr = d.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    const completedDayKey = toDateKey(d);
    if (completedDayKey === taskDateKey) {
      return timeStr;
    }
    const dayStr = d.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
    });
    return `${dayStr}, ${timeStr}`;
  }

  // -------------------- Storage Helpers --------------------
  function sanitizeTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, 120);
    if (!title) return null;

    const category = CATEGORY_NAMES.includes(raw.category)
      ? raw.category
      : CATEGORY_NAMES[0];
    const priority = VALID_PRIORITIES.includes(raw.priority)
      ? raw.priority
      : '';
    const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 300) : '';
    const completed = Boolean(raw.completed);
    const createdAt = typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
      ? raw.createdAt
      : new Date().toISOString();
    const completedAt = completed
      ? (typeof raw.completedAt === 'string' && !Number.isNaN(Date.parse(raw.completedAt))
          ? raw.completedAt
          : createdAt)
      : null;
    const id = typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : generateId();

    return { id, title, category, note, priority, completed, createdAt, completedAt };
  }

  function sanitizeDataset(obj) {
    const clean = {};
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return clean;

    for (const [dateKey, list] of Object.entries(obj)) {
      if (!isValidDateKey(dateKey) || !Array.isArray(list)) continue;
      const validTasks = list.map(sanitizeTask).filter(Boolean);
      if (validTasks.length > 0) {
        clean[dateKey] = validTasks;
      }
    }
    return clean;
  }

  function loadAllTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return sanitizeDataset(parsed);
    } catch (err) {
      console.error('Failed to load tasks from localStorage:', err);
      return {};
    }
  }

  function saveAllTasks() {
    // Prune empty date arrays so History only lists dates with saved tasks
    for (const key of Object.keys(tasksByDate)) {
      if (!Array.isArray(tasksByDate[key]) || tasksByDate[key].length === 0) {
        delete tasksByDate[key];
      }
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasksByDate));
      return true;
    } catch (err) {
      console.error('Failed to save tasks to localStorage:', err);
      showToast('Could not save data: device storage may be full or restricted.');
      return false;
    }
  }

  function getTasksForDate(dateKey) {
    return Array.isArray(tasksByDate[dateKey]) ? tasksByDate[dateKey] : [];
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `t_${window.crypto.randomUUID()}`;
    }
    return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getStorageBytes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      return new Blob([raw]).size;
    } catch (err) {
      return 0;
    }
  }

  // -------------------- Theme Management --------------------
  function getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const valid = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', valid);
    if (dom.metaThemeColor) {
      dom.metaThemeColor.setAttribute('content', valid === 'dark' ? '#0f172a' : '#4f46e5');
    }
    if (dom.toggleDarkMode) {
      dom.toggleDarkMode.checked = valid === 'dark';
    }
    try {
      localStorage.setItem(THEME_KEY, valid);
    } catch (err) {
      // Ignore storage error for theme preference
    }
  }

  function toggleTheme() {
    applyTheme(getCurrentTheme() === 'dark' ? 'light' : 'dark');
  }

  // -------------------- Toast Notification --------------------
  function showToast(message, actionLabel = null, onAction = null) {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    dom.toastMessage.textContent = message;
    if (actionLabel && typeof onAction === 'function') {
      dom.toastAction.textContent = actionLabel;
      dom.toastAction.classList.remove('hidden');
      dom.toastAction.onclick = () => {
        onAction();
        hideToast();
      };
    } else {
      dom.toastAction.classList.add('hidden');
      dom.toastAction.onclick = null;
    }

    dom.toast.classList.remove('hidden');
    toastTimer = setTimeout(hideToast, actionLabel ? 4500 : 2800);
  }

  function hideToast() {
    dom.toast.classList.add('hidden');
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  // -------------------- Confirmation Dialog --------------------
  function openConfirm({ title, message, okLabel = 'Delete', onConfirm }) {
    dom.confirmTitle.textContent = title;
    dom.confirmMessage.textContent = message;
    dom.btnConfirmOk.textContent = okLabel;
    confirmCallback = onConfirm;
    dom.confirmModal.classList.remove('hidden');
  }

  function closeConfirm() {
    dom.confirmModal.classList.add('hidden');
    confirmCallback = null;
  }

  // -------------------- Task CRUD Operations --------------------
  function addTask({ title, category, note, priority }) {
    const task = {
      id: generateId(),
      title: title.trim(),
      category: CATEGORY_NAMES.includes(category) ? category : CATEGORY_NAMES[0],
      note: (note || '').trim(),
      priority: VALID_PRIORITIES.includes(priority) ? priority : '',
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    if (!Array.isArray(tasksByDate[selectedDate])) {
      tasksByDate[selectedDate] = [];
    }
    tasksByDate[selectedDate].unshift(task);
    saveAllTasks();
    renderAll();
    showToast('Task added');
  }

  function updateTask(taskId, { title, category, note, priority }) {
    const list = getTasksForDate(selectedDate);
    const task = list.find((t) => t.id === taskId);
    if (!task) return;

    task.title = title.trim();
    task.category = CATEGORY_NAMES.includes(category) ? category : task.category;
    task.note = (note || '').trim();
    task.priority = VALID_PRIORITIES.includes(priority) ? priority : '';

    saveAllTasks();
    renderAll();
    showToast('Task updated');
  }

  function toggleTaskStatus(taskId) {
    const list = getTasksForDate(selectedDate);
    const task = list.find((t) => t.id === taskId);
    if (!task) return;

    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;
    lastToggledId = taskId;

    saveAllTasks();
    renderAll();
    showToast(task.completed ? 'Marked as completed' : 'Moved back to pending');

    // Clear pop animation marker
    setTimeout(() => {
      if (lastToggledId === taskId) lastToggledId = null;
    }, 350);
  }

  function deleteTask(taskId) {
    const list = getTasksForDate(selectedDate);
    const task = list.find((t) => t.id === taskId);
    if (!task) return;

    openConfirm({
      title: 'Delete Task?',
      message: `Remove "${task.title}" from ${formatRelativeLabel(selectedDate) === 'Today' ? 'today' : formatDateDisplay(selectedDate)}?`,
      okLabel: 'Delete',
      onConfirm: () => {
        const idx = list.findIndex((t) => t.id === taskId);
        if (idx === -1) return;
        list.splice(idx, 1);
        saveAllTasks();
        renderAll();
        showToast('Task deleted');
      },
    });
  }

  function moveTaskToToday(taskId, sourceDateKey) {
    const todayKey = getTodayKey();
    if (sourceDateKey === todayKey) return;

    const sourceList = getTasksForDate(sourceDateKey);
    const idx = sourceList.findIndex((t) => t.id === taskId);
    if (idx === -1) return;

    const [task] = sourceList.splice(idx, 1);
    const movedTask = {
      ...task,
      completed: false,
      completedAt: null,
    };

    if (!Array.isArray(tasksByDate[todayKey])) {
      tasksByDate[todayKey] = [];
    }
    tasksByDate[todayKey].unshift(movedTask);
    saveAllTasks();
    renderAll();

    showToast('Moved to Today', 'Undo', () => {
      const todayList = getTasksForDate(todayKey);
      const tIdx = todayList.findIndex((t) => t.id === movedTask.id);
      if (tIdx !== -1) todayList.splice(tIdx, 1);
      if (!Array.isArray(tasksByDate[sourceDateKey])) {
        tasksByDate[sourceDateKey] = [];
      }
      tasksByDate[sourceDateKey].splice(idx, 0, task);
      saveAllTasks();
      renderAll();
      showToast('Move undone');
    });
  }

  // -------------------- Rendering --------------------
  function renderAll() {
    renderDateHeader();
    renderProgress();
    renderCategoryFilterBar();
    renderTasksView();
    renderHistoryView();
    renderSettingsInfo();
  }

  function renderDateHeader() {
    const todayKey = getTodayKey();
    const diff = diffDaysFromToday(selectedDate);
    dom.dateRelativeLabel.textContent = formatRelativeLabel(selectedDate);
    dom.dateDisplayLabel.textContent = formatDateDisplay(selectedDate);
    dom.datePickerInput.value = selectedDate;

    if (diff !== 0) {
      dom.todayBanner.classList.remove('hidden');
      dom.todayBannerText.textContent = diff < 0
        ? 'Viewing a previous date'
        : 'Viewing a future date';
    } else {
      dom.todayBanner.classList.add('hidden');
    }

    if (activeView === 'tasks') {
      dom.headerSubtitle.textContent = diff === 0 ? 'Today’s Tasks' : formatDateDisplay(selectedDate);
    } else if (activeView === 'history') {
      dom.headerSubtitle.textContent = 'Past Records';
    } else {
      dom.headerSubtitle.textContent = 'Backup & Settings';
    }
  }

  function renderProgress() {
    const dayTasks = getTasksForDate(selectedDate);
    const total = dayTasks.length;
    const completed = dayTasks.filter((t) => t.completed).length;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

    dom.progressSummary.textContent = total === 0
      ? 'No tasks scheduled yet'
      : `${completed} of ${total} completed`;
    dom.progressPercent.textContent = `${percent}%`;
    dom.progressPercent.classList.toggle('complete', total > 0 && completed === total);
    dom.progressFill.style.width = `${percent}%`;
    dom.progressFill.classList.toggle('complete', total > 0 && completed === total);
    dom.progressTrack.setAttribute('aria-valuenow', String(percent));

    // Category mini-pills for the day
    if (total === 0) {
      dom.progressCats.innerHTML = '';
      return;
    }

    const counts = {};
    for (const t of dayTasks) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }

    dom.progressCats.innerHTML = CATEGORY_NAMES
      .filter((name) => counts[name] > 0)
      .map((name) => `
        <span class="cat-pill" data-category="${escapeHtml(name)}">
          <span class="cat-dot"></span>
          ${escapeHtml(name)} · ${counts[name]}
        </span>
      `)
      .join('');
  }

  function renderCategoryFilterBar() {
    const dayTasks = getTasksForDate(selectedDate);
    const options = ['All', ...CATEGORY_NAMES];

    dom.categoryFilterBar.innerHTML = options.map((catName) => {
      const isActive = activeCategoryFilter === catName;
      const count = catName === 'All'
        ? dayTasks.length
        : dayTasks.filter((t) => t.category === catName).length;
      const catMeta = CATEGORIES.find((c) => c.name === catName);
      const dotHtml = catMeta
        ? `<span class="cat-dot" style="background:${catMeta.dotVar}"></span>`
        : '';

      return `
        <button
          type="button"
          class="cat-filter-chip ${isActive ? 'active' : ''}"
          data-category="${escapeHtml(catName)}"
          role="tab"
          aria-selected="${isActive}"
        >
          ${dotHtml}
          <span>${escapeHtml(catName)}</span>
          <span class="chip-count">${count}</span>
        </button>
      `;
    }).join('');
  }

  function renderTasksView() {
    const dayTasks = getTasksForDate(selectedDate);
    const filtered = activeCategoryFilter === 'All'
      ? dayTasks
      : dayTasks.filter((t) => t.category === activeCategoryFilter);

    const pendingTasks = filtered.filter((t) => !t.completed);
    const completedTasks = filtered.filter((t) => t.completed);

    // Sort completed by most recently completed
    completedTasks.sort((a, b) => {
      const ta = Date.parse(a.completedAt || a.createdAt || 0);
      const tb = Date.parse(b.completedAt || b.createdAt || 0);
      return tb - ta;
    });

    // Update live tab badges
    dom.countPending.textContent = String(pendingTasks.length);
    dom.countCompleted.textContent = String(completedTasks.length);
    dom.countAll.textContent = String(filtered.length);

    dom.statusTabs.forEach((btn) => {
      const isSelected = btn.dataset.tab === activeStatusTab;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });

    // Empty state if entire day or filtered category has zero tasks
    if (filtered.length === 0) {
      const isCategoryFiltered = activeCategoryFilter !== 'All';
      dom.taskListsContainer.innerHTML = buildEmptyState(
        isCategoryFiltered ? 'No tasks in this category' : 'No tasks for this day',
        isCategoryFiltered
          ? `There are no "${activeCategoryFilter}" tasks on ${formatDateDisplay(selectedDate)}.`
          : 'Tap the + button below to add your first task.'
      );
      return;
    }

    if (activeStatusTab === 'pending') {
      dom.taskListsContainer.innerHTML = pendingTasks.length > 0
        ? `<div class="task-list">${pendingTasks.map(renderTaskCard).join('')}</div>`
        : buildEmptyState(
            'All caught up!',
            activeCategoryFilter === 'All'
              ? 'Every task for this date is completed. Nice work!'
              : `All "${activeCategoryFilter}" tasks are completed.`
          );
      return;
    }

    if (activeStatusTab === 'completed') {
      dom.taskListsContainer.innerHTML = completedTasks.length > 0
        ? `<div class="task-list">${completedTasks.map(renderTaskCard).join('')}</div>`
        : buildEmptyState(
            'Nothing completed yet',
            'Tap the circle beside any pending task to mark it done.'
          );
      return;
    }

    // 'all' view: display Pending and Completed in two clearly separated sections
    const parts = [];
    if (pendingTasks.length > 0) {
      parts.push(`
        <div class="section-group">
          <h3 class="section-heading">
            <span>Pending</span>
            <span class="section-badge">${pendingTasks.length}</span>
          </h3>
          <div class="task-list">${pendingTasks.map(renderTaskCard).join('')}</div>
        </div>
      `);
    }
    if (completedTasks.length > 0) {
      parts.push(`
        <div class="section-group">
          <h3 class="section-heading">
            <span>Completed</span>
            <span class="section-badge">${completedTasks.length}</span>
          </h3>
          <div class="task-list">${completedTasks.map(renderTaskCard).join('')}</div>
        </div>
      `);
    }
    dom.taskListsContainer.innerHTML = parts.join('');
  }

  function renderTaskCard(task) {
    const isPastDate = diffDaysFromToday(selectedDate) < 0;
    const canMoveToToday = isPastDate && !task.completed;
    const completedTimeStr = task.completed ? formatCompletedTime(task.completedAt, selectedDate) : '';
    const justToggled = task.id === lastToggledId ? 'just-toggled' : '';

    return `
      <article class="task-card ${task.completed ? 'is-completed' : ''} ${justToggled}" data-id="${escapeHtml(task.id)}" data-category="${escapeHtml(task.category)}">
        <button
          type="button"
          class="task-check-btn"
          data-action="toggle"
          data-id="${escapeHtml(task.id)}"
          aria-label="${task.completed ? 'Mark as pending' : 'Mark as completed'}"
          title="${task.completed ? 'Mark pending' : 'Mark completed'}"
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </button>

        <div class="task-body">
          <p class="task-title">${escapeHtml(task.title)}</p>
          ${task.note ? `<p class="task-note">${escapeHtml(task.note)}</p>` : ''}

          <div class="task-meta">
            <span class="cat-pill" data-category="${escapeHtml(task.category)}">
              <span class="cat-dot"></span>
              ${escapeHtml(task.category)}
            </span>
            ${task.priority ? `<span class="priority-pill ${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>` : ''}
            ${completedTimeStr ? `
              <span class="completed-time" title="Completed time">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9"/>
                  <polyline points="12 7 12 12 15 14"/>
                </svg>
                ${escapeHtml(completedTimeStr)}
              </span>
            ` : ''}
          </div>

          ${canMoveToToday ? `
            <button type="button" class="btn-move-today" data-action="move-today" data-id="${escapeHtml(task.id)}">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h14"/>
                <path d="M13 6l6 6-6 6"/>
              </svg>
              Move to Today
            </button>
          ` : ''}
        </div>

        <div class="task-actions">
          <button
            type="button"
            class="task-action-btn"
            data-action="edit"
            data-id="${escapeHtml(task.id)}"
            aria-label="Edit task"
            title="Edit"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9"/>
              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
            </svg>
          </button>
          <button
            type="button"
            class="task-action-btn delete"
            data-action="delete"
            data-id="${escapeHtml(task.id)}"
            aria-label="Delete task"
            title="Delete"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6M14 11v6"/>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
            </svg>
          </button>
        </div>
      </article>
    `;
  }

  function buildEmptyState(title, desc) {
    return `
      <div class="empty-state">
        <div class="empty-icon">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 11l3 3L22 4"/>
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
          </svg>
        </div>
        <p class="empty-title">${escapeHtml(title)}</p>
        <p class="empty-desc">${escapeHtml(desc)}</p>
      </div>
    `;
  }

  function renderHistoryView() {
    const dateKeys = Object.keys(tasksByDate)
      .filter((k) => Array.isArray(tasksByDate[k]) && tasksByDate[k].length > 0)
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0)); // newest first

    let totalDone = 0;
    let totalPending = 0;
    for (const k of dateKeys) {
      for (const t of tasksByDate[k]) {
        if (t.completed) totalDone += 1;
        else totalPending += 1;
      }
    }

    dom.statTotalDays.textContent = String(dateKeys.length);
    dom.statTotalDone.textContent = String(totalDone);
    dom.statTotalPending.textContent = String(totalPending);

    if (dateKeys.length === 0) {
      dom.historyList.innerHTML = buildEmptyState(
        'No history yet',
        'Tasks you create will appear here grouped by date.'
      );
      return;
    }

    const todayKey = getTodayKey();
    dom.historyList.innerHTML = dateKeys.map((dateKey) => {
      const list = tasksByDate[dateKey];
      const done = list.filter((t) => t.completed).length;
      const pending = list.length - done;
      const pct = Math.round((done / list.length) * 100);
      const isToday = dateKey === todayKey;
      const isYesterday = diffDaysFromToday(dateKey) === -1;
      const tag = isToday ? 'Today' : isYesterday ? 'Yesterday' : '';

      const catCounts = {};
      for (const t of list) {
        catCounts[t.category] = (catCounts[t.category] || 0) + 1;
      }
      const catPills = CATEGORY_NAMES
        .filter((name) => catCounts[name] > 0)
        .map((name) => `
          <span class="cat-pill" data-category="${escapeHtml(name)}">
            <span class="cat-dot"></span>
            ${escapeHtml(name)} ${catCounts[name]}
          </span>
        `)
        .join('');

      return `
        <button type="button" class="history-card" data-date="${escapeHtml(dateKey)}">
          <div class="history-card-top">
            <span class="history-date-title">
              ${escapeHtml(formatDateDisplay(dateKey))}
              ${tag ? `<span class="history-date-tag">${tag}</span>` : ''}
            </span>
            <span class="history-ratio">${pct}%</span>
          </div>

          <div class="history-counts">
            <span class="history-done-label">${done} completed</span>
            <span class="history-pending-label">${pending} pending</span>
          </div>

          <div class="history-mini-track">
            <div class="history-mini-fill ${pending === 0 ? 'complete' : ''}" style="width: ${pct}%"></div>
          </div>

          <div class="history-cats">${catPills}</div>
        </button>
      `;
    }).join('');
  }

  function renderSettingsInfo() {
    const dateKeys = Object.keys(tasksByDate).filter((k) => tasksByDate[k].length > 0);
    const totalTasks = dateKeys.reduce((acc, k) => acc + tasksByDate[k].length, 0);
    const kb = (getStorageBytes() / 1024).toFixed(1);

    dom.storageSummary.textContent = `${dateKeys.length} ${dateKeys.length === 1 ? 'date' : 'dates'} · ${totalTasks} ${totalTasks === 1 ? 'task' : 'tasks'} stored on this device`;
    dom.storageSizeText.textContent = `${kb} KB`;
    dom.toggleDarkMode.checked = getCurrentTheme() === 'dark';

    updateNetworkStatus();
    updateInstallUI();
  }

  function updateNetworkStatus() {
    const online = navigator.onLine;
    dom.networkStatusPill.textContent = online ? 'Online' : 'Offline';
    dom.networkStatusPill.classList.toggle('offline', !online);
  }

  // -------------------- View Switching --------------------
  function switchView(viewName) {
    if (!dom.views[viewName]) return;
    activeView = viewName;

    Object.entries(dom.views).forEach(([key, el]) => {
      el.classList.toggle('active', key === viewName);
    });

    dom.navItems.forEach((item) => {
      const isActive = item.dataset.view === viewName;
      item.classList.toggle('active', isActive);
      if (isActive) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });

    dom.btnFabAdd.classList.toggle('hidden', viewName !== 'tasks');
    renderDateHeader();

    if (viewName === 'history') renderHistoryView();
    if (viewName === 'settings') renderSettingsInfo();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // -------------------- Task Modal (Create / Edit) --------------------
  function renderCategoryPicker() {
    dom.categoryPicker.innerHTML = CATEGORIES.map((cat) => `
      <button
        type="button"
        class="cat-select-chip ${formSelectedCategory === cat.name ? 'active' : ''}"
        data-category="${escapeHtml(cat.name)}"
        role="radio"
        aria-checked="${formSelectedCategory === cat.name}"
      >
        <span class="cat-dot" style="background:${cat.dotVar}"></span>
        <span>${escapeHtml(cat.name)}</span>
      </button>
    `).join('');
  }

  function renderPriorityPicker() {
    dom.priorityPicker.querySelectorAll('.priority-chip').forEach((chip) => {
      const isSelected = chip.dataset.priority === formSelectedPriority;
      chip.classList.toggle('active', isSelected);
      chip.setAttribute('aria-checked', String(isSelected));
    });
  }

  function openTaskModal(taskToEdit = null) {
    dom.taskTitleError.classList.add('hidden');
    if (taskToEdit) {
      dom.taskModalTitle.textContent = 'Edit Task';
      dom.btnSaveTask.textContent = 'Save Changes';
      dom.taskEditId.value = taskToEdit.id;
      dom.taskTitleInput.value = taskToEdit.title;
      dom.taskNoteInput.value = taskToEdit.note || '';
      formSelectedCategory = taskToEdit.category;
      formSelectedPriority = taskToEdit.priority || '';
    } else {
      dom.taskModalTitle.textContent = 'New Task';
      dom.btnSaveTask.textContent = 'Add Task';
      dom.taskEditId.value = '';
      dom.taskTitleInput.value = '';
      dom.taskNoteInput.value = '';
      formSelectedCategory = activeCategoryFilter !== 'All' ? activeCategoryFilter : CATEGORY_NAMES[0];
      formSelectedPriority = '';
    }

    const rel = formatRelativeLabel(selectedDate);
    dom.taskModalDate.textContent = rel === 'Today'
      ? `Today · ${formatDateDisplay(selectedDate)}`
      : `${rel} · ${formatDateDisplay(selectedDate)}`;

    renderCategoryPicker();
    renderPriorityPicker();
    dom.taskModal.classList.remove('hidden');

    setTimeout(() => {
      dom.taskTitleInput.focus();
    }, 60);
  }

  function closeTaskModal() {
    dom.taskModal.classList.add('hidden');
  }

  function handleTaskFormSubmit(e) {
    e.preventDefault();
    const title = dom.taskTitleInput.value.trim();
    if (!title) {
      dom.taskTitleError.classList.remove('hidden');
      dom.taskTitleInput.focus();
      return;
    }

    const payload = {
      title,
      category: formSelectedCategory,
      note: dom.taskNoteInput.value,
      priority: formSelectedPriority,
    };

    const editId = dom.taskEditId.value;
    if (editId) {
      updateTask(editId, payload);
    } else {
      addTask(payload);
    }

    closeTaskModal();
  }

  // -------------------- Export / Import (JSON & CSV) --------------------
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function exportJsonBackup() {
    const dateStamp = getTodayKey();
    const payload = {
      app: 'DayFlow Daily Task Tracker',
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      data: tasksByDate,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `dayflow-backup-${dateStamp}.json`);
    showToast('JSON backup downloaded');
  }

  function csvEscape(value) {
    const str = String(value ?? '');
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCsvReport() {
    const dateKeys = Object.keys(tasksByDate).sort();
    const rows = [['Date', 'Title', 'Category', 'Priority', 'Status', 'Completed Time']];

    for (const dateKey of dateKeys) {
      for (const task of tasksByDate[dateKey]) {
        const completedText = task.completed && task.completedAt
          ? new Date(task.completedAt).toLocaleString()
          : '';
        rows.push([
          dateKey,
          task.title,
          task.category,
          task.priority ? task.priority.charAt(0).toUpperCase() + task.priority.slice(1) : 'None',
          task.completed ? 'Completed' : 'Pending',
          completedText,
        ]);
      }
    }

    if (rows.length === 1) {
      showToast('No tasks to export yet');
      return;
    }

    // Add UTF-8 BOM for clean Excel / Google Sheets compatibility
    const csvContent = '\uFEFF' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `dayflow-report-${getTodayKey()}.csv`);
    showToast('CSV report downloaded');
  }

  function handleImportFileSelected(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const rawData = parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object'
          ? parsed.data
          : parsed;
        const cleanData = sanitizeDataset(rawData);
        const dateCount = Object.keys(cleanData).length;
        const taskCount = Object.values(cleanData).reduce((sum, list) => sum + list.length, 0);

        if (taskCount === 0) {
          showToast('No valid tasks found in that backup file.');
          return;
        }

        pendingImportData = cleanData;
        dom.importMessage.textContent = `Found ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'} across ${dateCount} ${dateCount === 1 ? 'date' : 'dates'}. How would you like to restore them?`;
        dom.importModal.classList.remove('hidden');
      } catch (err) {
        console.error('Import error:', err);
        showToast('Invalid JSON backup file.');
      }
    };
    reader.onerror = () => showToast('Could not read selected file.');
    reader.readAsText(file);
  }

  function applyImport(mode) {
    if (!pendingImportData) return;

    if (mode === 'replace') {
      tasksByDate = pendingImportData;
      showToast('Backup restored (replaced existing tasks)');
    } else {
      // Merge: add non-duplicate tasks (by id) into each date
      for (const [dateKey, list] of Object.entries(pendingImportData)) {
        if (!Array.isArray(tasksByDate[dateKey])) {
          tasksByDate[dateKey] = [];
        }
        const existingIds = new Set(tasksByDate[dateKey].map((t) => t.id));
        for (const task of list) {
          if (!existingIds.has(task.id)) {
            tasksByDate[dateKey].push(task);
          }
        }
      }
      showToast('Backup merged successfully');
    }

    pendingImportData = null;
    dom.importModal.classList.add('hidden');
    saveAllTasks();
    renderAll();
  }

  // -------------------- PWA Install Handling --------------------
  function isRunningStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || window.navigator.standalone === true;
  }

  function updateInstallUI() {
    if (isRunningStandalone()) {
      dom.btnInstallHeader.classList.add('hidden');
      dom.installStatusText.textContent = 'DayFlow is already installed on this device.';
      dom.btnInstallSettingsLabel.textContent = 'App Installed';
      dom.btnInstallSettings.disabled = true;
      dom.btnInstallSettings.style.opacity = '0.65';
      dom.installHint.classList.add('hidden');
      return;
    }

    dom.btnInstallSettings.disabled = false;
    dom.btnInstallSettings.style.opacity = '1';
    dom.btnInstallSettingsLabel.textContent = 'Install App';

    if (deferredInstallPrompt) {
      dom.btnInstallHeader.classList.remove('hidden');
      dom.installStatusText.textContent = 'Ready to install directly onto your Home Screen.';
      dom.installHint.classList.add('hidden');
    } else {
      dom.btnInstallHeader.classList.add('hidden');
      dom.installStatusText.textContent = 'Install DayFlow to your Home Screen for one-tap offline access.';
    }
  }

  async function triggerInstallPrompt() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      updateInstallUI();
      if (choice && choice.outcome === 'accepted') {
        showToast('App installed! Check your Home Screen.');
      }
      return;
    }

    // Helpful fallback when browser doesn't emit beforeinstallprompt (e.g. iOS Safari or non-HTTPS localhost)
    dom.installHint.innerHTML =
      'To install manually: open your browser menu (<strong>⋮</strong> on Chrome Android or <strong>Share</strong> on iOS Safari) and choose <strong>“Install app”</strong> or <strong>“Add to Home Screen”</strong>. Note: the automatic prompt requires HTTPS hosting (such as GitHub Pages or Netlify).';
    dom.installHint.classList.remove('hidden');
  }

  // -------------------- Service Worker Registration --------------------
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      dom.swStatusText.textContent = 'Not supported';
      return;
    }

    const isSecure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isSecure) {
      dom.swStatusText.textContent = 'Needs HTTPS/localhost';
      return;
    }

    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        dom.swStatusText.textContent = reg.active ? 'Ready (Offline)' : 'Caching…';
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'activated' || installing.state === 'installed') {
              dom.swStatusText.textContent = 'Ready (Offline)';
            }
          });
        });
      })
      .catch((err) => {
        console.warn('Service Worker registration failed:', err);
        dom.swStatusText.textContent = 'Unavailable';
      });
  }

  // -------------------- Event Listeners --------------------
  function bindEvents() {
    // Theme toggle
    dom.btnThemeToggle.addEventListener('click', toggleTheme);
    dom.toggleDarkMode.addEventListener('change', (e) => {
      applyTheme(e.target.checked ? 'dark' : 'light');
    });

    // Install buttons
    dom.btnInstallHeader.addEventListener('click', triggerInstallPrompt);
    dom.btnInstallSettings.addEventListener('click', triggerInstallPrompt);

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallUI();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallUI();
      showToast('DayFlow installed!');
    });

    // Network status
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);

    // Bottom navigation
    dom.navItems.forEach((item) => {
      item.addEventListener('click', () => switchView(item.dataset.view));
    });

    // Date navigation
    dom.btnPrevDay.addEventListener('click', () => {
      selectedDate = shiftDateKey(selectedDate, -1);
      renderAll();
    });

    dom.btnNextDay.addEventListener('click', () => {
      selectedDate = shiftDateKey(selectedDate, 1);
      renderAll();
    });

    dom.datePickerInput.addEventListener('change', (e) => {
      if (isValidDateKey(e.target.value)) {
        selectedDate = e.target.value;
        renderAll();
      }
    });

    dom.btnGoToday.addEventListener('click', () => {
      selectedDate = getTodayKey();
      renderAll();
    });

    // Category filter chips (event delegation)
    dom.categoryFilterBar.addEventListener('click', (e) => {
      const chip = e.target.closest('.cat-filter-chip');
      if (!chip) return;
      activeCategoryFilter = chip.dataset.category;
      renderCategoryFilterBar();
      renderTasksView();
    });

    // Status tabs
    dom.statusTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeStatusTab = btn.dataset.tab;
        renderTasksView();
      });
    });

    // Task actions (event delegation)
    dom.taskListsContainer.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;
      const taskId = actionBtn.dataset.id;

      if (action === 'toggle') {
        toggleTaskStatus(taskId);
      } else if (action === 'edit') {
        const task = getTasksForDate(selectedDate).find((t) => t.id === taskId);
        if (task) openTaskModal(task);
      } else if (action === 'delete') {
        deleteTask(taskId);
      } else if (action === 'move-today') {
        moveTaskToToday(taskId, selectedDate);
      }
    });

    // History card click -> jump to that date
    dom.historyList.addEventListener('click', (e) => {
      const card = e.target.closest('.history-card');
      if (!card) return;
      const dateKey = card.dataset.date;
      if (!isValidDateKey(dateKey)) return;
      selectedDate = dateKey;
      activeCategoryFilter = 'All';
      // Show Pending if there are uncompleted items on that date, else Completed
      const list = getTasksForDate(dateKey);
      const hasPending = list.some((t) => !t.completed);
      activeStatusTab = hasPending ? 'pending' : 'completed';
      switchView('tasks');
      renderAll();
    });

    // FAB & Task Modal
    dom.btnFabAdd.addEventListener('click', () => openTaskModal());
    dom.btnCloseTaskModal.addEventListener('click', closeTaskModal);
    dom.btnCancelTask.addEventListener('click', closeTaskModal);
    dom.taskForm.addEventListener('submit', handleTaskFormSubmit);

    dom.taskTitleInput.addEventListener('input', () => {
      if (dom.taskTitleInput.value.trim()) {
        dom.taskTitleError.classList.add('hidden');
      }
    });

    dom.taskModal.addEventListener('click', (e) => {
      if (e.target === dom.taskModal) closeTaskModal();
    });

    dom.categoryPicker.addEventListener('click', (e) => {
      const chip = e.target.closest('.cat-select-chip');
      if (!chip) return;
      formSelectedCategory = chip.dataset.category;
      renderCategoryPicker();
    });

    dom.priorityPicker.addEventListener('click', (e) => {
      const chip = e.target.closest('.priority-chip');
      if (!chip) return;
      formSelectedPriority = chip.dataset.priority;
      renderPriorityPicker();
    });

    // Confirmation modal
    dom.btnConfirmCancel.addEventListener('click', closeConfirm);
    dom.btnConfirmOk.addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirm();
      if (typeof cb === 'function') cb();
    });
    dom.confirmModal.addEventListener('click', (e) => {
      if (e.target === dom.confirmModal) closeConfirm();
    });

    // Backup & Restore actions
    dom.btnExportJson.addEventListener('click', exportJsonBackup);
    dom.btnExportCsv.addEventListener('click', exportCsvReport);
    dom.btnImportJson.addEventListener('click', () => dom.importFileInput.click());
    dom.importFileInput.addEventListener('change', handleImportFileSelected);

    dom.btnImportMerge.addEventListener('click', () => applyImport('merge'));
    dom.btnImportReplace.addEventListener('click', () => applyImport('replace'));
    dom.btnImportCancel.addEventListener('click', () => {
      pendingImportData = null;
      dom.importModal.classList.add('hidden');
    });
    dom.importModal.addEventListener('click', (e) => {
      if (e.target === dom.importModal) {
        pendingImportData = null;
        dom.importModal.classList.add('hidden');
      }
    });

    // Clear all data
    dom.btnClearAll.addEventListener('click', () => {
      openConfirm({
        title: 'Clear All Data?',
        message: 'This will permanently delete all saved tasks across every date from this device. Download a JSON backup first if you want to keep them.',
        okLabel: 'Clear All',
        onConfirm: () => {
          tasksByDate = {};
          saveAllTasks();
          activeCategoryFilter = 'All';
          renderAll();
          showToast('All tasks cleared');
        },
      });
    });

    // Keyboard shortcuts (Escape closes modals)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!dom.taskModal.classList.contains('hidden')) closeTaskModal();
        if (!dom.confirmModal.classList.contains('hidden')) closeConfirm();
        if (!dom.importModal.classList.contains('hidden')) {
          pendingImportData = null;
          dom.importModal.classList.add('hidden');
        }
      }
    });
  }

  // -------------------- Initialize --------------------
  function init() {
    applyTheme(getCurrentTheme());
    bindEvents();
    renderAll();
    registerServiceWorker();
  }

  init();
})();
