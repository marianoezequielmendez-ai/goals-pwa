import {
  formatSpanishDate,
  getISOWeekInfo,
  getQuarterInfo,
  formatRelativeScoreChange,
  formatDateTime,
  getLocalDateKey
} from './dates.js';
import { getDailyQuote } from './quotes.js';
import { renderWheelSVG, getAverageScore } from './wheel.js';
import { uid, createArea, addHistoryEntry, validateState } from './state.js';

export function createUI({ getState, commitState, applyTheme }) {
  const els = {
    currentDate: document.getElementById('current-date'),
    saveStatus: document.getElementById('save-status'),
    tabsList: document.getElementById('tabs-list'),
    mainGrid: document.getElementById('main-grid'),
    goalsPane: document.getElementById('goals-pane'),
    wheelPane: document.getElementById('wheel-pane'),
    historyModal: document.getElementById('history-modal'),
    historyList: document.getElementById('history-list'),
    historyCount: document.getElementById('history-count'),
    clearHistoryBtn: document.getElementById('clear-history-btn'),
    settingsModal: document.getElementById('settings-modal'),
    importFeedback: document.getElementById('import-feedback')
  };

  let saveTimer = null;
  let clearHistoryConfirm = false;
  let showQuarterConfig = false;

  function showSavedIndicator() {
    if (!els.saveStatus) return;
    els.saveStatus.textContent = 'Guardado';
    els.saveStatus.style.opacity = '1';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      els.saveStatus.style.opacity = '0.75';
    }, 1200);
  }

  function persist(shouldRenderAll = false) {
    commitState();
    showSavedIndicator();
    if (shouldRenderAll) renderAll();
  }

  function setActiveTab(tabId) {
    const state = getState();
    state.activeTab = tabId;
    showQuarterConfig = false;
    persist(false);
    renderTabs();
    renderGoalsPane();
    // En móvil, al elegir un tab de área o General, mostrar el panel de Objetivos
    setMobilePane('goals');
  }

  function setMobilePane(pane) {
    els.mainGrid.setAttribute('data-active-pane', pane);
    document.querySelectorAll('.segment-btn').forEach((btn) => {
      const active = btn.dataset.mobilePane === pane;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function renderHeaderDate() {
    els.currentDate.textContent = formatSpanishDate(new Date());
  }

  function renderTabs() {
    const state = getState();
    if (state.activeTab !== 'general' && !state.areas.some((a) => a.id === state.activeTab)) {
      state.activeTab = 'general';
    }

    els.tabsList.innerHTML = '';

    const generalBtn = document.createElement('button');
    generalBtn.type = 'button';
    generalBtn.className = `tab-btn${state.activeTab === 'general' ? ' active' : ''}`;
    generalBtn.setAttribute('role', 'tab');
    generalBtn.setAttribute('aria-selected', String(state.activeTab === 'general'));
    generalBtn.textContent = 'General';
    generalBtn.addEventListener('click', () => setActiveTab('general'));
    els.tabsList.appendChild(generalBtn);

    state.areas.forEach((area) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tab-btn${state.activeTab === area.id ? ' active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(state.activeTab === area.id));
      btn.dataset.tabId = area.id;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = area.name;

      const pill = document.createElement('span');
      pill.className = 'tab-score-pill';
      pill.textContent = `${area.score}`;

      btn.append(nameSpan, pill);
      btn.addEventListener('click', () => setActiveTab(area.id));
      els.tabsList.appendChild(btn);
    });
  }

  function renderGoalsPane() {
    const state = getState();
    els.goalsPane.innerHTML = '';

    if (state.activeTab === 'general') {
      renderGeneralTab(state);
    } else {
      const area = state.areas.find((a) => a.id === state.activeTab);
      if (area) {
        renderAreaTab(state, area);
      } else {
        state.activeTab = 'general';
        renderGeneralTab(state);
      }
    }
  }

  function formatQuarterCountdown(qInfo) {
    if (qInfo.daysRemaining > 1) return `Trimestre Q${qInfo.quarterNumber}: quedan ${qInfo.daysRemaining} días`;
    if (qInfo.daysRemaining === 1) return `Trimestre Q${qInfo.quarterNumber}: queda 1 día`;
    if (qInfo.daysRemaining === 0) return `Trimestre Q${qInfo.quarterNumber}: cierra hoy`;
    return `Trimestre Q${qInfo.quarterNumber}: venció hace ${Math.abs(qInfo.daysRemaining)}d`;
  }

  function formatWeekBadge(wInfo) {
    const daysText =
      wInfo.daysUntilSunday === 0
        ? 'cierra hoy'
        : wInfo.daysUntilSunday === 1
          ? 'queda 1 día para el dom'
          : `quedan ${wInfo.daysUntilSunday} días para el dom`;
    return `Semana ${wInfo.weekNumber} · ${daysText}`;
  }

  function renderGeneralTab(state) {
    // 1. Frase motivadora del día
    const quoteResult = getDailyQuote(state, false);
    if (quoteResult.changed) {
      state.dailyQuote = quoteResult.record;
      commitState();
    }

    const quoteCard = document.createElement('article');
    quoteCard.className = 'card quote-card';

    const quoteContent = document.createElement('div');
    quoteContent.className = 'quote-content';

    const eyebrow = document.createElement('div');
    eyebrow.className = 'quote-eyebrow';
    eyebrow.textContent = 'Enfoque del día';

    const quoteText = document.createElement('p');
    quoteText.className = 'quote-text';
    quoteText.textContent = `“${quoteResult.quote.text}”`;

    const quoteAuthor = document.createElement('p');
    quoteAuthor.className = 'quote-author';
    quoteAuthor.textContent = `— ${quoteResult.quote.author}`;

    quoteContent.append(eyebrow, quoteText, quoteAuthor);

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'quote-refresh-btn';
    refreshBtn.title = 'Cambiar frase';
    refreshBtn.setAttribute('aria-label', 'Cambiar frase motivadora');
    refreshBtn.textContent = '↻';
    refreshBtn.addEventListener('click', () => {
      const next = getDailyQuote(state, true);
      state.dailyQuote = next.record;
      quoteText.textContent = `“${next.quote.text}”`;
      quoteAuthor.textContent = `— ${next.quote.author}`;
      persist(false);
    });

    quoteCard.append(quoteContent, refreshBtn);
    els.goalsPane.appendChild(quoteCard);

    // 2. Barra de tiempo (trimestre y semana ISO-8601)
    const qInfo = getQuarterInfo(state.customQuarterEnd);
    const wInfo = getISOWeekInfo();

    const metaBar = document.createElement('div');
    metaBar.className = 'summary-meta-bar';

    const title = document.createElement('h2');
    title.className = 'card-title';
    title.textContent = 'Resumen por áreas';

    const badgesWrap = document.createElement('div');
    badgesWrap.className = 'summary-badges';

    const qBadge = document.createElement('span');
    qBadge.className = 'badge badge-accent';
    qBadge.textContent = formatQuarterCountdown(qInfo);

    const wBadge = document.createElement('span');
    wBadge.className = 'badge';
    wBadge.textContent = formatWeekBadge(wInfo);

    badgesWrap.append(qBadge, wBadge);
    metaBar.append(title, badgesWrap);
    els.goalsPane.appendChild(metaBar);

    // 3. Tarjetas resumen de cada área
    const grid = document.createElement('div');
    grid.className = 'summary-grid';

    state.areas.forEach((area) => {
      const card = document.createElement('article');
      card.className = 'card summary-area-card';

      const head = document.createElement('div');
      head.className = 'summary-area-head';

      const areaBtn = document.createElement('button');
      areaBtn.type = 'button';
      areaBtn.className = 'summary-area-title-btn';
      areaBtn.textContent = area.name;
      areaBtn.addEventListener('click', () => setActiveTab(area.id));

      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'badge badge-accent';
      scoreBadge.textContent = `${area.score}/10`;

      head.append(areaBtn, scoreBadge);
      card.appendChild(head);

      // Mi Norte
      const northWrap = document.createElement('div');
      const northLabel = document.createElement('div');
      northLabel.className = 'summary-section-label';
      northLabel.textContent = 'Mi Norte';
      const northVal = document.createElement('p');
      northVal.className = 'summary-north';
      northVal.textContent = area.north.trim() || 'Sin misión definida aún.';
      northWrap.append(northLabel, northVal);
      card.appendChild(northWrap);

      // Objetivos Trimestrales
      const qWrap = document.createElement('div');
      const qLabel = document.createElement('div');
      qLabel.className = 'summary-section-label';
      qLabel.textContent = `Trimestrales (${area.quarterlyGoals.filter((g) => g.done).length}/${area.quarterlyGoals.length})`;
      qWrap.appendChild(qLabel);

      if (area.quarterlyGoals.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'muted-text';
        empty.style.margin = '0';
        empty.textContent = 'Sin objetivos trimestrales.';
        qWrap.appendChild(empty);
      } else {
        const ul = document.createElement('ul');
        ul.className = 'summary-goals-list';
        area.quarterlyGoals.forEach((g) => {
          const li = document.createElement('li');
          li.className = `summary-quarterly-item${g.done ? ' done' : ''}`;
          li.textContent = `${g.done ? '✓' : '•'} ${g.text}`;
          ul.appendChild(li);
        });
        qWrap.appendChild(ul);
      }
      card.appendChild(qWrap);

      // Objetivos Semanales (interactivos con checkboxes)
      const wWrap = document.createElement('div');
      const wLabel = document.createElement('div');
      wLabel.className = 'summary-section-label';
      wLabel.textContent = `Semanales (${area.weeklyGoals.filter((g) => g.done).length}/${area.weeklyGoals.length})`;
      wWrap.appendChild(wLabel);

      if (area.weeklyGoals.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'muted-text';
        empty.style.margin = '0';
        empty.textContent = 'Sin acciones semanales.';
        wWrap.appendChild(empty);
      } else {
        const ul = document.createElement('ul');
        ul.className = 'summary-goals-list';
        area.weeklyGoals.forEach((g) => {
          const li = document.createElement('li');
          const label = document.createElement('label');
          label.className = `summary-weekly-check${g.done ? ' done' : ''}`;

          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'goal-checkbox';
          cb.checked = g.done;
          cb.addEventListener('change', () => {
            g.done = cb.checked;
            label.classList.toggle('done', g.done);
            wLabel.textContent = `Semanales (${area.weeklyGoals.filter((x) => x.done).length}/${area.weeklyGoals.length})`;
            persist(false);
          });

          const span = document.createElement('span');
          span.textContent = g.text;

          label.append(cb, span);
          li.appendChild(label);
          ul.appendChild(li);
        });
        wWrap.appendChild(ul);
      }
      card.appendChild(wWrap);

      const footer = document.createElement('div');
      footer.className = 'summary-card-footer';
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'link-btn';
      editBtn.textContent = 'Editar en su tab →';
      editBtn.addEventListener('click', () => setActiveTab(area.id));
      footer.appendChild(editBtn);
      card.appendChild(footer);

      grid.appendChild(card);
    });

    els.goalsPane.appendChild(grid);
  }

  function renderAreaTab(state, area) {
    const qInfo = getQuarterInfo(state.customQuarterEnd);
    const wInfo = getISOWeekInfo();

    // Cabecera del área
    const heroCard = document.createElement('article');
    heroCard.className = 'card area-hero';
    const h1 = document.createElement('h1');
    h1.textContent = area.name;
    const scorePill = document.createElement('span');
    scorePill.className = 'badge badge-accent';
    scorePill.textContent = `Nivel actual: ${area.score}/10`;
    heroCard.append(h1, scorePill);
    els.goalsPane.appendChild(heroCard);

    // 1. Mi Norte (Misión editable al hacer clic)
    const northCard = document.createElement('article');
    northCard.className = 'card';
    const northHead = document.createElement('div');
    northHead.className = 'card-header';
    const northTitle = document.createElement('h2');
    northTitle.className = 'card-title';
    northTitle.textContent = 'Mi Norte (Misión del área)';
    northHead.appendChild(northTitle);
    northCard.appendChild(northHead);

    const northContainer = document.createElement('div');
    const renderNorthDisplay = () => {
      northContainer.innerHTML = '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `north-display${area.north.trim() ? '' : ' empty'}`;
      btn.textContent = area.north.trim() || 'Haz clic para definir tu Norte o propósito en esta área…';
      btn.addEventListener('click', () => {
        northContainer.innerHTML = '';
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'input-field';
        input.value = area.north;
        input.placeholder = 'Ej. Lograr estabilidad financiera con 6 meses de reserva…';

        let cancelled = false;
        const commitNorth = () => {
          if (cancelled) return;
          area.north = input.value.trim();
          persist(false);
          renderNorthDisplay();
        };

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            input.blur();
          } else if (e.key === 'Escape') {
            cancelled = true;
            renderNorthDisplay();
          }
        });
        input.addEventListener('blur', commitNorth);

        northContainer.appendChild(input);
        input.focus();
      });
      northContainer.appendChild(btn);
    };
    renderNorthDisplay();
    northCard.appendChild(northContainer);
    els.goalsPane.appendChild(northCard);

    // 2. Objetivos Trimestrales + cuenta regresiva configurable
    const qCard = document.createElement('article');
    qCard.className = 'card';

    const qHead = document.createElement('div');
    qHead.className = 'card-header';
    const qTitle = document.createElement('h2');
    qTitle.className = 'card-title';
    qTitle.textContent = 'Objetivos Trimestrales';

    const qActions = document.createElement('div');
    qActions.style.display = 'flex';
    qActions.style.gap = '0.5rem';
    qActions.style.flexWrap = 'wrap';

    const qBadgeBtn = document.createElement('button');
    qBadgeBtn.type = 'button';
    qBadgeBtn.className = 'badge badge-accent badge-clickable';
    qBadgeBtn.title = 'Haz clic para configurar fecha de cierre personalizada';
    qBadgeBtn.textContent = `${formatQuarterCountdown(qInfo)} (${qInfo.formattedEnd}${qInfo.isCustom ? ' · Manual' : ''})`;
    qBadgeBtn.addEventListener('click', () => {
      showQuarterConfig = !showQuarterConfig;
      renderGoalsPane();
    });

    qActions.appendChild(qBadgeBtn);

    if (area.quarterlyGoals.some((g) => g.done)) {
      const clearDoneBtn = document.createElement('button');
      clearDoneBtn.type = 'button';
      clearDoneBtn.className = 'btn-ghost-sm';
      clearDoneBtn.textContent = 'Limpiar completados';
      clearDoneBtn.addEventListener('click', () => {
        area.quarterlyGoals = area.quarterlyGoals.filter((g) => !g.done);
        persist(true);
      });
      qActions.appendChild(clearDoneBtn);
    }

    qHead.append(qTitle, qActions);
    qCard.appendChild(qHead);

    if (showQuarterConfig) {
      const cfgBar = document.createElement('div');
      cfgBar.className = 'quarter-custom-bar';

      const lbl = document.createElement('label');
      lbl.textContent = 'Cierre del trimestre:';
      lbl.htmlFor = 'custom-quarter-date';

      const dateInput = document.createElement('input');
      dateInput.type = 'date';
      dateInput.id = 'custom-quarter-date';
      dateInput.className = 'input-field';
      dateInput.style.width = 'auto';
      dateInput.value = qInfo.endDateStr;
      dateInput.addEventListener('change', () => {
        if (dateInput.value) {
          state.customQuarterEnd = dateInput.value;
          persist(true);
        }
      });

      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = 'btn-secondary';
      autoBtn.textContent = 'Modo automático';
      autoBtn.addEventListener('click', () => {
        state.customQuarterEnd = null;
        showQuarterConfig = false;
        persist(true);
      });

      cfgBar.append(lbl, dateInput, autoBtn);
      qCard.appendChild(cfgBar);
    }

    qCard.appendChild(
      buildGoalListSection(area.quarterlyGoals, 'Agregar objetivo trimestral…', () => persist(true), () => persist(false))
    );
    els.goalsPane.appendChild(qCard);

    // 3. Objetivos Semanales + Semana ISO-8601
    const wCard = document.createElement('article');
    wCard.className = 'card';

    const wHead = document.createElement('div');
    wHead.className = 'card-header';
    const wTitle = document.createElement('h2');
    wTitle.className = 'card-title';
    wTitle.textContent = `Objetivos Semanales (${area.weeklyGoals.length}/5)`;

    const wBadge = document.createElement('span');
    wBadge.className = 'badge';
    wBadge.textContent = formatWeekBadge(wInfo);

    wHead.append(wTitle, wBadge);
    wCard.appendChild(wHead);

    const wHint = document.createElement('p');
    wHint.className = 'muted-text';
    wHint.style.margin = '0 0 0.75rem';
    wHint.textContent = 'Enfócate en 3 a 5 acciones clave para esta semana.';
    wCard.appendChild(wHint);

    wCard.appendChild(
      buildGoalListSection(area.weeklyGoals, 'Agregar acción semanal…', () => persist(true), () => persist(false))
    );
    els.goalsPane.appendChild(wCard);
  }

  function buildGoalListSection(goalsArray, placeholder, onStructuralChange, onToggleOnly) {
    const frag = document.createDocumentFragment();
    const ul = document.createElement('ul');
    ul.className = 'goal-list';

    goalsArray.forEach((goal) => {
      const li = document.createElement('li');
      li.className = `goal-item${goal.done ? ' done' : ''}`;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'goal-checkbox';
      cb.checked = goal.done;
      cb.setAttribute('aria-label', `Marcar "${goal.text}"`);
      cb.addEventListener('change', () => {
        goal.done = cb.checked;
        li.classList.toggle('done', goal.done);
        onToggleOnly();
      });

      const textWrap = document.createElement('div');
      textWrap.style.flex = '1';
      textWrap.style.minWidth = '0';

      const renderText = () => {
        textWrap.innerHTML = '';
        const span = document.createElement('div');
        span.className = 'goal-text';
        span.textContent = goal.text;
        span.title = 'Haz clic para editar';
        span.addEventListener('click', () => {
          textWrap.innerHTML = '';
          const editInput = document.createElement('input');
          editInput.type = 'text';
          editInput.className = 'input-field';
          editInput.value = goal.text;

          let cancelled = false;
          const commitEdit = () => {
            if (cancelled) return;
            const trimmed = editInput.value.trim();
            if (trimmed) {
              goal.text = trimmed;
              onToggleOnly();
            }
            renderText();
          };

          editInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              editInput.blur();
            } else if (e.key === 'Escape') {
              cancelled = true;
              renderText();
            }
          });
          editInput.addEventListener('blur', commitEdit);

          textWrap.appendChild(editInput);
          editInput.focus();
        });
        textWrap.appendChild(span);
      };
      renderText();

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'goal-delete-btn';
      delBtn.setAttribute('aria-label', `Eliminar "${goal.text}"`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        const idx = goalsArray.indexOf(goal);
        if (idx !== -1) {
          goalsArray.splice(idx, 1);
          onStructuralChange();
        }
      });

      li.append(cb, textWrap, delBtn);
      ul.appendChild(li);
    });

    frag.appendChild(ul);

    const form = document.createElement('form');
    form.className = 'add-form';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input-field';
    input.placeholder = placeholder;

    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'btn-primary';
    addBtn.textContent = 'Agregar';

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      goalsArray.push({ id: uid('goal'), text: val, done: false });
      input.value = '';
      onStructuralChange();
    });

    form.append(input, addBtn);
    frag.appendChild(form);
    return frag;
  }

  // ==========================================================================
  // Rueda de la Vida (SVG + CRUD + Reordenamiento ▲/▼ y Pointer Drag & Drop)
  // ==========================================================================
  function renderWheelPane() {
    const state = getState();
    els.wheelPane.innerHTML = '';

    // 1. Tarjeta del Gráfico Radial
    const chartCard = document.createElement('article');
    chartCard.className = 'card';

    const chartHead = document.createElement('div');
    chartHead.className = 'card-header';
    const chartTitle = document.createElement('h2');
    chartTitle.className = 'card-title';
    chartTitle.textContent = 'Rueda de la Vida';

    const avgBadge = document.createElement('span');
    avgBadge.className = 'badge badge-accent';
    avgBadge.id = 'wheel-avg-badge';
    avgBadge.textContent = `Promedio: ${getAverageScore(state.areas)}/10`;

    chartHead.append(chartTitle, avgBadge);
    chartCard.appendChild(chartHead);

    const svgWrap = document.createElement('div');
    svgWrap.className = 'wheel-svg-wrap';
    const svgContainer = document.createElement('div');
    svgContainer.id = 'wheel-svg-container';
    svgContainer.style.width = '100%';
    svgContainer.style.display = 'flex';
    svgContainer.style.justifyContent = 'center';

    const tooltipEl = document.createElement('div');
    tooltipEl.className = 'wheel-tooltip';
    tooltipEl.id = 'wheel-tooltip';

    renderWheelSVG(svgContainer, state.areas, tooltipEl, (areaId) => setActiveTab(areaId));

    svgWrap.append(svgContainer, tooltipEl);
    chartCard.appendChild(svgWrap);
    els.wheelPane.appendChild(chartCard);

    // 2. Tarjeta de Gestión de Áreas
    const listCard = document.createElement('article');
    listCard.className = 'card';

    const listHead = document.createElement('div');
    listHead.className = 'card-header';
    const listTitle = document.createElement('h2');
    listTitle.className = 'card-title';
    listTitle.textContent = 'Áreas y niveles';
    const countBadge = document.createElement('span');
    countBadge.className = 'badge';
    countBadge.textContent = `${state.areas.length} áreas`;
    listHead.append(listTitle, countBadge);
    listCard.appendChild(listHead);

    const crudList = document.createElement('div');
    crudList.className = 'areas-crud-list';

    state.areas.forEach((area, index) => {
      const row = document.createElement('div');
      row.className = 'area-row';
      row.dataset.areaId = area.id;

      const top = document.createElement('div');
      top.className = 'area-row-top';

      const left = document.createElement('div');
      left.className = 'area-row-left';

      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.title = 'Arrastrar para reordenar';
      handle.setAttribute('aria-label', 'Arrastrar para reordenar');
      handle.textContent = '⠿';
      attachPointerDrag(handle, row, crudList, state);

      // Nombre editable estable hasta Enter (o Esc para cancelar)
      const nameWrap = document.createElement('div');
      nameWrap.style.flex = '1';
      nameWrap.style.minWidth = '0';

      const renderNameButton = () => {
        nameWrap.innerHTML = '';
        const nameBtn = document.createElement('button');
        nameBtn.type = 'button';
        nameBtn.className = 'area-name-btn';
        nameBtn.textContent = area.name;
        nameBtn.title = 'Haz clic para renombrar (Enter para guardar, Esc para cancelar)';
        nameBtn.addEventListener('click', () => {
          nameWrap.innerHTML = '';
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'input-field';
          input.value = area.name;
          input.setAttribute('aria-label', `Renombrar ${area.name}`);

          const finishEdit = (save) => {
            if (save) {
              const trimmed = input.value.trim();
              if (trimmed && trimmed !== area.name) {
                const oldName = area.name;
                area.name = trimmed;
                addHistoryEntry(state, 'rename', trimmed, `Renombrada de “${oldName}” a “${trimmed}”`);
                persist(true);
                return;
              }
            }
            renderNameButton();
          };

          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              finishEdit(true);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              finishEdit(false);
            }
          });

          nameWrap.appendChild(input);
          input.focus();
          input.select();
        });
        nameWrap.appendChild(nameBtn);
      };
      renderNameButton();

      left.append(handle, nameWrap);

      const actions = document.createElement('div');
      actions.className = 'area-row-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'mini-btn';
      upBtn.textContent = '▲';
      upBtn.title = 'Subir área';
      upBtn.disabled = index === 0;
      upBtn.addEventListener('click', () => moveArea(index, index - 1));

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'mini-btn';
      downBtn.textContent = '▼';
      downBtn.title = 'Bajar área';
      downBtn.disabled = index === state.areas.length - 1;
      downBtn.addEventListener('click', () => moveArea(index, index + 1));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn danger';
      delBtn.textContent = '✕';
      delBtn.title = 'Eliminar área';
      delBtn.disabled = state.areas.length <= 1;
      delBtn.addEventListener('click', () => {
        if (state.areas.length <= 1) return;
        const removed = state.areas.splice(index, 1)[0];
        addHistoryEntry(state, 'delete', removed.name, `Área eliminada (último nivel: ${removed.score}/10)`);
        if (state.activeTab === removed.id) state.activeTab = 'general';
        persist(true);
      });

      actions.append(upBtn, downBtn, delBtn);
      top.append(left, actions);

      // Slider 1-10
      const sliderRow = document.createElement('div');
      sliderRow.className = 'area-row-slider';

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.className = 'score-slider';
      slider.min = '1';
      slider.max = '10';
      slider.step = '1';
      slider.value = String(area.score);
      slider.setAttribute('aria-label', `Nivel de ${area.name}`);

      const scoreLabel = document.createElement('span');
      scoreLabel.className = 'score-value';
      scoreLabel.textContent = `${area.score}/10`;

      const metaRow = document.createElement('div');
      metaRow.className = 'area-row-meta';
      const lastChangeSpan = document.createElement('span');
      lastChangeSpan.textContent = `Último cambio: ${formatRelativeScoreChange(area.lastScoreChange)}`;
      const openTabLink = document.createElement('button');
      openTabLink.type = 'button';
      openTabLink.className = 'link-btn';
      openTabLink.style.minHeight = '28px';
      openTabLink.style.padding = '0';
      openTabLink.textContent = 'Abrir metas →';
      openTabLink.addEventListener('click', () => setActiveTab(area.id));
      metaRow.append(lastChangeSpan, openTabLink);

      let scoreBeforeDrag = area.score;
      slider.addEventListener('pointerdown', () => {
        scoreBeforeDrag = area.score;
      });
      slider.addEventListener('input', () => {
        const val = Number(slider.value);
        area.score = val;
        scoreLabel.textContent = `${val}/10`;
        avgBadge.textContent = `Promedio: ${getAverageScore(state.areas)}/10`;
        renderWheelSVG(svgContainer, state.areas, tooltipEl, (areaId) => setActiveTab(areaId));
        const pill = els.tabsList.querySelector(`[data-tab-id="${area.id}"] .tab-score-pill`);
        if (pill) pill.textContent = String(val);
      });
      slider.addEventListener('change', () => {
        const newScore = Number(slider.value);
        if (newScore !== scoreBeforeDrag) {
          area.lastScoreChange = new Date().toISOString();
          addHistoryEntry(state, 'score', area.name, `Nivel actualizado de ${scoreBeforeDrag}/10 a ${newScore}/10`);
          scoreBeforeDrag = newScore;
        }
        lastChangeSpan.textContent = `Último cambio: ${formatRelativeScoreChange(area.lastScoreChange)}`;
        persist(false);
        if (state.activeTab === 'general' || state.activeTab === area.id) {
          renderGoalsPane();
        }
      });

      sliderRow.append(slider, scoreLabel);
      row.append(top, sliderRow, metaRow);
      crudList.appendChild(row);
    });

    listCard.appendChild(crudList);

    // Formulario para agregar nueva área
    const addForm = document.createElement('form');
    addForm.className = 'add-form';
    const addInput = document.createElement('input');
    addInput.type = 'text';
    addInput.className = 'input-field';
    addInput.placeholder = 'Nueva área de vida…';
    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'btn-primary';
    addBtn.textContent = 'Agregar';

    addForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = addInput.value.trim();
      if (!name) return;
      const newArea = createArea(name, 5);
      newArea.lastScoreChange = new Date().toISOString();
      state.areas.push(newArea);
      addHistoryEntry(state, 'add', newArea.name, `Área agregada con nivel inicial ${newArea.score}/10`);
      addInput.value = '';
      persist(true);
    });

    addForm.append(addInput, addBtn);
    listCard.appendChild(addForm);
    els.wheelPane.appendChild(listCard);
  }

  function moveArea(fromIndex, toIndex) {
    const state = getState();
    if (toIndex < 0 || toIndex >= state.areas.length || fromIndex === toIndex) return;
    const [moved] = state.areas.splice(fromIndex, 1);
    state.areas.splice(toIndex, 0, moved);
    persist(true);
  }

  function attachPointerDrag(handle, row, listContainer, state) {
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      row.classList.add('dragging');
      const draggedId = row.dataset.areaId;
      let targetId = draggedId;

      const onMove = (ev) => {
        const rows = Array.from(listContainer.querySelectorAll('.area-row'));
        rows.forEach((r) => r.classList.remove('drag-over'));
        const hit = rows.find((r) => {
          if (r === row) return false;
          const rect = r.getBoundingClientRect();
          return ev.clientY >= rect.top && ev.clientY <= rect.bottom;
        });
        if (hit) {
          hit.classList.add('drag-over');
          targetId = hit.dataset.areaId;
        } else {
          targetId = draggedId;
        }
      };

      const onUp = () => {
        row.classList.remove('dragging');
        listContainer.querySelectorAll('.area-row').forEach((r) => r.classList.remove('drag-over'));
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);

        if (targetId && targetId !== draggedId) {
          const fromIdx = state.areas.findIndex((a) => a.id === draggedId);
          const toIdx = state.areas.findIndex((a) => a.id === targetId);
          if (fromIdx !== -1 && toIdx !== -1) {
            moveArea(fromIdx, toIdx);
          }
        }
      };

      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    });
  }

  // ==========================================================================
  // Modales (Historial y Configuración/Respaldo)
  // ==========================================================================
  function renderHistoryModal() {
    const state = getState();
    clearHistoryConfirm = false;
    els.clearHistoryBtn.textContent = 'Vaciar historial';
    els.historyCount.textContent = `${state.history.length} ${state.history.length === 1 ? 'registro' : 'registros'}`;
    els.historyList.innerHTML = '';

    if (state.history.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-text';
      empty.textContent = 'Aún no hay movimientos registrados. Cambia un nivel o gestiona tus áreas para ver el historial aquí.';
      els.historyList.appendChild(empty);
      return;
    }

    state.history.forEach((entry, idx) => {
      const item = document.createElement('div');
      item.className = 'history-item';

      const info = document.createElement('div');
      info.className = 'history-item-info';

      const title = document.createElement('div');
      title.className = 'history-item-title';
      title.textContent = entry.areaName;

      const detail = document.createElement('div');
      detail.className = 'history-item-detail';
      detail.textContent = entry.detail;

      const time = document.createElement('div');
      time.className = 'history-item-time';
      time.textContent = formatDateTime(entry.timestamp);

      info.append(title, detail, time);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'goal-delete-btn';
      delBtn.title = 'Eliminar registro';
      delBtn.setAttribute('aria-label', 'Eliminar registro');
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        state.history.splice(idx, 1);
        persist(false);
        renderHistoryModal();
      });

      item.append(info, delBtn);
      els.historyList.appendChild(item);
    });
  }

  function handleClearHistory() {
    const state = getState();
    if (state.history.length === 0) return;
    if (!clearHistoryConfirm) {
      clearHistoryConfirm = true;
      els.clearHistoryBtn.textContent = '¿Confirmar vaciado?';
      return;
    }
    state.history = [];
    clearHistoryConfirm = false;
    persist(false);
    renderHistoryModal();
  }

  function exportJSON() {
    const state = getState();
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `goals-respaldo-${getLocalDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importJSON(file, onImportedState) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const result = validateState(parsed);
        if (!result.ok) {
          showImportFeedback(result.error, true);
          return;
        }
        onImportedState(result.state);
        applyTheme(result.state.theme);
        persist(true);
        showImportFeedback('Respaldo importado correctamente.', false);
      } catch (_) {
        showImportFeedback('El archivo no es un JSON válido.', true);
      }
    };
    reader.readAsText(file);
  }

  function showImportFeedback(msg, isError) {
    els.importFeedback.textContent = msg;
    els.importFeedback.className = `feedback-msg ${isError ? 'error' : 'success'}`;
  }

  function openModal(id) {
    if (id === 'history-modal') renderHistoryModal();
    if (id === 'settings-modal') els.importFeedback.className = 'feedback-msg hidden';
    document.getElementById(id)?.classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  }

  function renderAll() {
    renderHeaderDate();
    renderTabs();
    renderGoalsPane();
    renderWheelPane();
  }

  return {
    renderAll,
    setActiveTab,
    setMobilePane,
    openModal,
    closeModal,
    handleClearHistory,
    exportJSON,
    importJSON
  };
}
