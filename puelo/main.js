// Club de Ajedrez Lago Puelo · ranking interno (v2.0)
// Datos: jugadores_actualizados.json (historial de ELO por ritmo) y reporte_resumido.json (variaciones).

const LIMITE = 15;
const estado = { modo: 'standard', busqueda: '', abierto: null, todos: false };
let jugadores = [];
let variaciones = {};

const tabla = document.getElementById('tabla');
const estadoEl = document.getElementById('estado');
const verMas = document.getElementById('ver-mas');
const buscar = document.getElementById('buscar');
const SVG = 'http://www.w3.org/2000/svg';

const normalizar = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const historial = (j, modo) => (modo === 'blitz' ? j.historial_elo_blitz : j.historial_elo) || [];

function ranking(modo) {
    return jugadores
        .filter(j => historial(j, modo).length)
        .sort((a, b) => historial(b, modo).at(-1) - historial(a, modo).at(-1))
        .map((j, i) => ({ ...j, pos: i + 1, hist: historial(j, modo) }));
}

function el(tag, attrs = {}, ...hijos) {
    const e = attrs.svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === 'svg') continue;
        if (k === 'text') e.textContent = v;
        else e.setAttribute(k, v);
    }
    hijos.forEach(h => h && e.appendChild(h));
    return e;
}

// Escala valores de ELO a coordenadas dentro de una caja
function puntos(hist, ancho, alto, margen) {
    const min = Math.min(...hist), max = Math.max(...hist);
    const rango = max - min || 1;
    const paso = hist.length > 1 ? (ancho - 2 * margen.x) / (hist.length - 1) : 0;
    return hist.map((v, i) => ({
        x: hist.length > 1 ? margen.x + i * paso : ancho / 2,
        y: max === min ? alto / 2 : margen.top + (1 - (v - min) / rango) * (alto - margen.top - margen.bottom),
        v
    }));
}

function sparkline(hist) {
    const p = puntos(hist, 120, 32, { x: 4, top: 4, bottom: 4 });
    const svg = el('svg', { svg: 1, class: 'spark', viewBox: '0 0 120 32', 'aria-hidden': 'true' });
    if (p.length > 1) svg.appendChild(el('path', { svg: 1, d: 'M' + p.map(q => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' L') }));
    const u = p.at(-1);
    svg.appendChild(el('circle', { svg: 1, cx: u.x, cy: u.y, r: 3.5 }));
    return svg;
}

function grafico(j) {
    const W = 640, H = 240;
    const p = puntos(j.hist, W, H, { x: 36, top: 34, bottom: 40 });
    const svg = el('svg', { svg: 1, class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img' });
    svg.setAttribute('aria-label', `Evolución del ELO de ${j.nombre}: ${j.hist.join(', ')}`);
    const grid = el('g', { svg: 1, class: 'grid' });
    [34, (H - 40 + 34) / 2, H - 40].forEach(y => grid.appendChild(el('line', { svg: 1, x1: 20, x2: W - 20, y1: y, y2: y })));
    svg.appendChild(grid);
    if (p.length > 1) {
        const linea = 'M' + p.map(q => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' L');
        svg.appendChild(el('path', { svg: 1, class: 'area', d: `${linea} L${p.at(-1).x} ${H - 40} L${p[0].x} ${H - 40} Z` }));
        svg.appendChild(el('path', { svg: 1, class: 'line', d: linea }));
    }
    p.forEach((q, i) => {
        svg.appendChild(el('circle', { svg: 1, class: i === p.length - 1 ? 'pt pt--last' : 'pt', cx: q.x, cy: q.y, r: 5 }));
        svg.appendChild(el('text', { svg: 1, class: 'val', x: q.x, y: q.y - 12, 'text-anchor': 'middle', text: q.v }));
        svg.appendChild(el('text', { svg: 1, x: q.x, y: H - 18, 'text-anchor': 'middle', text: i + 1 }));
    });
    svg.appendChild(el('text', { svg: 1, x: W / 2, y: H - 2, 'text-anchor': 'middle', text: 'Actualizaciones del ranking' }));
    return svg;
}

function detalle(j) {
    const mejor = Math.max(...j.hist);
    const cambio = j.hist.at(-1) - j.hist[0];
    const stats = el('ul', { class: 'stats' });
    [
        ['ELO actual', j.hist.at(-1)],
        ['Mejor ELO', mejor],
        ['Desde el primer registro', (cambio > 0 ? '+' : '') + cambio],
        ['Partidas jugadas', j.partidas_jugadas ?? '—']
    ].forEach(([k, v]) => stats.appendChild(el('li', {}, el('span', { text: k }), el('strong', { text: String(v) }))));
    const td = el('td', { colspan: 5 }, el('div', { class: 'detail__grid' }, grafico(j), stats));
    return el('tr', { class: 'detail', id: `detalle-${j.pos}` }, td);
}

function fila(j) {
    const abierto = estado.abierto === j.nombre;
    const boton = el('button', { type: 'button', class: 'player', 'aria-expanded': String(abierto), 'aria-controls': `detalle-${j.pos}`, text: j.nombre });
    boton.addEventListener('click', () => {
        estado.abierto = abierto ? null : j.nombre;
        render();
    });
    const v = variaciones[j.nombre] || 0;
    const varTxt = (v > 0 ? '+' : '') + v.toFixed(2);
    const varClase = v > 0 ? 'var var--up' : v < 0 ? 'var var--down' : 'var var--flat';
    return el('tr', { class: j.pos <= 5 ? 'row row--top' : 'row' },
        el('td', { class: 'pos', text: j.pos }),
        el('td', {}, boton),
        el('td', { class: 'c-spark' }, sparkline(j.hist)),
        el('td', { class: 't-num elo', text: j.hist.at(-1) }),
        el('td', { class: `t-num ${varClase}`, text: varTxt })
    );
}

function render() {
    const lista = ranking(estado.modo);
    const q = normalizar(estado.busqueda.trim());
    const filtrada = q ? lista.filter(j => normalizar(j.nombre).includes(q)) : lista;
    const visible = q || estado.todos ? filtrada : filtrada.slice(0, LIMITE);

    tabla.replaceChildren();
    visible.forEach(j => {
        tabla.appendChild(fila(j));
        if (estado.abierto === j.nombre) tabla.appendChild(detalle(j));
    });

    if (q) {
        estadoEl.textContent = filtrada.length
            ? `${filtrada.length} ${filtrada.length === 1 ? 'resultado' : 'resultados'} para “${estado.busqueda.trim()}”.`
            : `No hay jugadores que coincidan con “${estado.busqueda.trim()}”. Probá con el apellido.`;
    } else {
        estadoEl.textContent = '';
    }

    const sobran = !q && lista.length > LIMITE;
    verMas.hidden = !sobran;
    verMas.textContent = estado.todos ? 'Mostrar solo los primeros 15' : `Ver los ${lista.length} jugadores`;
}

document.querySelectorAll('.seg__btn').forEach(b => b.addEventListener('click', () => {
    estado.modo = b.dataset.mode;
    estado.abierto = null;
    document.querySelectorAll('.seg__btn').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    render();
}));
buscar.addEventListener('input', () => { estado.busqueda = buscar.value; render(); });
verMas.addEventListener('click', () => {
    estado.todos = !estado.todos;
    render();
    if (!estado.todos) document.getElementById('ranking').scrollIntoView();
});

Promise.all([
    fetch('jugadores_actualizados.json').then(r => r.json()),
    fetch('reporte_resumido.json').then(r => r.json()).catch(() => ({}))
]).then(([datos, reporte]) => {
    jugadores = datos;
    variaciones = reporte.variaciones_totales || {};
    render();
}).catch(() => {
    estadoEl.textContent = 'No se pudo cargar el ranking. Recargá la página para intentarlo de nuevo.';
});

// Año del pie, generado al cargar
document.querySelectorAll('.anio').forEach(e => { e.textContent = new Date().getFullYear(); });
