/**
 * Gráfico radial (araña) SVG nativo para la Rueda de la Vida (nivel actual 1-10).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, text = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = text;
  return el;
}

function truncateLabel(name, maxLen = 16) {
  if (name.length <= maxLen) return name;
  return name.slice(0, maxLen - 1) + '…';
}

export function getAverageScore(areas) {
  if (!areas.length) return '0.0';
  const sum = areas.reduce((acc, a) => acc + a.score, 0);
  return (sum / areas.length).toFixed(1);
}

/**
 * Renderiza el SVG de la Rueda de la Vida en el contenedor indicado.
 */
export function renderWheelSVG(container, areas, tooltipEl, onSelectArea) {
  container.innerHTML = '';

  const size = 360;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 112;
  const count = areas.length;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${size} ${size}`,
    class: 'wheel-svg',
    role: 'img',
    'aria-label': 'Gráfico radial Rueda de la Vida'
  });

  if (count === 0) {
    container.appendChild(svg);
    return;
  }

  const angleFor = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / count;

  // 1. Anillos concéntricos (niveles 2, 4, 6, 8, 10)
  const levels = [2, 4, 6, 8, 10];
  for (const lvl of levels) {
    const r = (lvl / 10) * maxR;
    if (count >= 3) {
      const pts = areas
        .map((_, i) => {
          const a = angleFor(i);
          return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
        })
        .join(' ');
      svg.appendChild(
        svgEl('polygon', {
          points: pts,
          fill: 'none',
          stroke: 'var(--wheel-grid)',
          'stroke-width': lvl === 10 ? '1.5' : '1'
        })
      );
    } else {
      svg.appendChild(
        svgEl('circle', {
          cx,
          cy,
          r: r.toFixed(1),
          fill: 'none',
          stroke: 'var(--wheel-grid)',
          'stroke-width': lvl === 10 ? '1.5' : '1'
        })
      );
    }
  }

  // Etiquetas de escala en el eje superior (2, 6, 10)
  for (const lvl of [2, 6, 10]) {
    const r = (lvl / 10) * maxR;
    svg.appendChild(
      svgEl(
        'text',
        {
          x: cx + 4,
          y: (cy - r + 3).toFixed(1),
          fill: 'var(--text-muted)',
          'font-size': '9',
          'font-weight': '600'
        },
        String(lvl)
      )
    );
  }

  // 2. Ejes radiales
  areas.forEach((_, i) => {
    const a = angleFor(i);
    svg.appendChild(
      svgEl('line', {
        x1: cx,
        y1: cy,
        x2: (cx + maxR * Math.cos(a)).toFixed(1),
        y2: (cy + maxR * Math.sin(a)).toFixed(1),
        stroke: 'var(--wheel-axis)',
        'stroke-width': '1'
      })
    );
  });

  // 3. Polígono de nivel actual (1-10)
  const dataPoints = areas.map((area, i) => {
    const a = angleFor(i);
    const r = (area.score / 10) * maxR;
    return {
      area,
      x: cx + r * Math.cos(a),
      y: cy + r * Math.sin(a),
      lx: cx + (maxR + 22) * Math.cos(a),
      ly: cy + (maxR + 22) * Math.sin(a),
      angle: a
    };
  });

  if (count >= 3) {
    svg.appendChild(
      svgEl('polygon', {
        points: dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
        fill: 'var(--wheel-fill)',
        stroke: 'var(--accent)',
        'stroke-width': '2.5',
        'stroke-linejoin': 'round'
      })
    );
  } else if (count === 2) {
    svg.appendChild(
      svgEl('line', {
        x1: dataPoints[0].x.toFixed(1),
        y1: dataPoints[0].y.toFixed(1),
        x2: dataPoints[1].x.toFixed(1),
        y2: dataPoints[1].y.toFixed(1),
        stroke: 'var(--accent)',
        'stroke-width': '2.5'
      })
    );
  }

  // 4. Vértices y etiquetas interactivas
  const setTooltip = (area) => {
    if (!tooltipEl) return;
    if (!area) {
      tooltipEl.innerHTML = 'Toca o pasa el cursor sobre un área para ver su nivel.';
      return;
    }
    tooltipEl.innerHTML = `${escapeHtml(area.name)}: <strong>${area.score}/10</strong>`;
  };
  setTooltip(null);

  dataPoints.forEach((p) => {
    const dot = svgEl('circle', {
      cx: p.x.toFixed(1),
      cy: p.y.toFixed(1),
      r: '5',
      fill: 'var(--accent)',
      stroke: 'var(--surface)',
      'stroke-width': '2',
      style: 'cursor: pointer; transition: r 0.15s ease;'
    });

    const hitArea = svgEl('circle', {
      cx: p.x.toFixed(1),
      cy: p.y.toFixed(1),
      r: '14',
      fill: 'transparent',
      style: 'cursor: pointer;'
    });

    const cos = Math.cos(p.angle);
    const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';

    const label = svgEl(
      'text',
      {
        x: p.lx.toFixed(1),
        y: (p.ly + 4).toFixed(1),
        fill: 'var(--text-secondary)',
        'font-size': '11',
        'font-weight': '600',
        'text-anchor': anchor,
        style: 'cursor: pointer;'
      },
      truncateLabel(p.area.name)
    );

    const highlight = (active) => {
      dot.setAttribute('r', active ? '7' : '5');
      label.setAttribute('fill', active ? 'var(--accent)' : 'var(--text-secondary)');
      setTooltip(active ? p.area : null);
    };

    [hitArea, label].forEach((node) => {
      node.addEventListener('mouseenter', () => highlight(true));
      node.addEventListener('mouseleave', () => highlight(false));
      node.addEventListener('click', () => {
        highlight(true);
        if (onSelectArea) onSelectArea(p.area.id);
      });
    });

    svg.appendChild(dot);
    svg.appendChild(hitArea);
    svg.appendChild(label);
  });

  container.appendChild(svg);
}

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
