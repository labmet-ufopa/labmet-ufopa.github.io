// Visualizador da previsão do WRF: lê <data-base>rodada.json e mostra as figuras de hora em hora.
// Serve às páginas previsao.html (previsao-dados/) e qualidade-do-ar.html (quimica-dados/); data-area e
// data-variavel no elemento #previsao escolhem o que aparece primeiro.
(function () {
  const raiz = document.getElementById('previsao');
  if (!raiz) return;
  const en = document.documentElement.lang === 'en';
  const base = raiz.dataset.base;
  const fuso = 'America/Santarem';
  const local = en ? 'en-GB' : 'pt-BR';
  const T = en ? {
    tocar: 'Play', pausar: 'Pause', erro: 'This map could not be loaded. Check your connection and try another time.',
    vazio: 'The forecast is not available right now. Please try again later.',
    antiga: 'This is the latest run available. The newest one has not arrived yet.',
    rodada: (dia, hh, loc) => `Run of ${dia}, ${hh} UTC (${loc} in Santarém).`,
    publicada: (q) => ` Maps ready ${q}.`, mapa: (v, a, t) => `Forecast map: ${v}, ${a}, valid ${t}, Santarém time`
  } : {
    tocar: 'Animar', pausar: 'Pausar', erro: 'Não foi possível carregar este mapa. Verifique a conexão e tente outro horário.',
    vazio: 'A previsão não está disponível no momento. Tente novamente mais tarde.',
    antiga: 'Esta é a rodada mais recente disponível. A de hoje ainda não chegou.',
    rodada: (dia, hh, loc) => `Rodada de ${dia}, ${hh} UTC (${loc} em Santarém).`,
    publicada: (q) => ` Mapas prontos em ${q}.`, mapa: (v, a, t) => `Mapa da previsão: ${v}, ${a}, válido para ${t}, horário de Santarém`
  };
  const $ = (s) => raiz.querySelector(s);
  const img = $('.prev-mapa img'), quadro = $('.prev-mapa'), aviso = $('.prev-aviso'), barra = $('#prev-hora');
  const botao = $('.prev-tocar'), dias = $('.prev-dias');
  let dados, area, variavel, hora, pedido = 0, tocando = false, relogio;

  const formata = (d, o) => new Intl.DateTimeFormat(local, { timeZone: fuso, ...o }).format(d);
  const instante = (h) => new Date(Date.parse(dados.inicio) + h * 3600e3);
  const dominio = () => dados.dominios.find((d) => d.id === area);
  const url = (h) => `${base}${area}/${variavel}/${String(h).padStart(3, '0')}.webp?v=${dados.versao || dados.rodada}`;
  const rotulo = (nome, valor) => raiz.querySelector(`input[name="${nome}"][value="${valor}"]`).dataset.nome;
  const quando = (h) => formata(instante(h), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  function carrega(h) {
    return new Promise((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i.src);
      i.onerror = falha;
      i.src = url(h);
    });
  }

  async function mostra() {
    const meu = ++pedido, horas = dominio().horas;
    barra.max = horas.length - 1;
    barra.value = horas.indexOf(hora);
    barra.setAttribute('aria-valuetext', quando(hora));
    $('.prev-nome').textContent = rotulo('variavel', variavel);
    $('.prev-quando').textContent = quando(hora);
    $('.prev-utc').textContent = `${instante(hora).toISOString().slice(11, 16)} UTC, +${hora} h`;
    $('.prev-antes').disabled = hora === horas[0];
    $('.prev-depois').disabled = hora === horas[horas.length - 1];
    const dia = formata(instante(hora), { dateStyle: 'short' });
    dias.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dia === dia)));
    raiz.querySelectorAll('[data-nota]').forEach((n) => { n.hidden = n.dataset.nota !== variavel; });
    quadro.classList.add('carregando');
    try {
      const src = await carrega(hora);
      if (meu !== pedido) return false;
      const d = dominio();
      img.width = d.largura; img.height = d.altura;
      img.src = src;
      img.alt = T.mapa(rotulo('variavel', variavel), rotulo('area', area), quando(hora));
      img.hidden = false;
      aviso.hidden = true;
      $('.prev-original').href = src;
    } catch (e) {
      if (meu !== pedido) return false;
      img.hidden = true;
      aviso.textContent = T.erro;
      aviso.hidden = false;
      para();
    }
    quadro.classList.remove('carregando');
    history.replaceState(null, '', `#area=${area}&mapa=${variavel}&h=${hora}`);
    const i = horas.indexOf(hora);
    horas.slice(i + 1, i + 4).forEach((h) => { new Image().src = url(h); });
    return true;
  }

  function vai(passo) {
    const horas = dominio().horas;
    const i = Math.min(horas.length - 1, Math.max(0, horas.indexOf(hora) + passo));
    hora = horas[i];
    return mostra();
  }

  function para() {
    tocando = false;
    clearTimeout(relogio);
    botao.querySelector('span').textContent = T.tocar;
    botao.classList.remove('tocando');
  }

  async function quadroSeguinte() {
    const horas = dominio().horas, i = horas.indexOf(hora);
    hora = horas[(i + 1) % horas.length];
    await mostra();
    if (tocando) relogio = setTimeout(quadroSeguinte, hora === horas[horas.length - 1] ? 1400 : 380);
  }

  function montaDias() {
    dias.textContent = '';
    const vistos = new Set();
    dominio().horas.forEach((h) => {
      const dia = formata(instante(h), { dateStyle: 'short' });
      if (vistos.has(dia)) return;
      vistos.add(dia);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'filtro';
      b.dataset.dia = dia;
      b.textContent = formata(instante(h), { weekday: 'short', day: 'numeric' });
      b.addEventListener('click', () => { para(); hora = h; mostra(); });
      dias.append(b);
    });
  }

  function maisPerto(h) {
    return dominio().horas.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a));
  }

  function comeca() {
    const p = new URLSearchParams(location.hash.slice(1));
    const temArea = (a) => dados.dominios.some((d) => d.id === a);
    area = [p.get('area'), raiz.dataset.area].find(temArea) || dados.dominios[0].id;
    variavel = [p.get('mapa'), raiz.dataset.variavel].find((v) => dados.variaveis.includes(v)) || dados.variaveis[0];
    const agora = (Date.now() - Date.parse(dados.inicio)) / 3600e3;
    hora = maisPerto(/^\d+$/.test(p.get('h') || '') ? Number(p.get('h')) : agora);
    raiz.querySelectorAll('input[name="variavel"]').forEach((r) => { r.closest('label').hidden = !dados.variaveis.includes(r.value); });
    raiz.querySelector(`input[name="area"][value="${area}"]`).checked = true;
    raiz.querySelector(`input[name="variavel"][value="${variavel}"]`).checked = true;
    const info = document.getElementById('prev-rodada');
    // a data da rodada em UTC, como no FTP (a de 00 UTC começa às 21h da véspera em Santarém)
    const inicio = new Date(dados.inicio), curto = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
    const dia = new Intl.DateTimeFormat(local, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(inicio);
    const pronto = new Date(dados.pronto);  // hora em que o pacote ficou pronto no laboratório (rodadas novas)
    info.textContent = T.rodada(dia, dados.inicio.slice(11, 13), formata(inicio, curto)) +
      (dados.pronto && !isNaN(pronto) ? T.publicada(formata(pronto, curto)) : '');
    if (agora > 36) { const a = $('.prev-antiga'); a.textContent = T.antiga; a.hidden = false; }
    montaDias();
    raiz.querySelectorAll('input[name="area"]').forEach((r) => r.addEventListener('change', () => {
      area = r.value; hora = maisPerto(hora); montaDias(); mostra();
    }));
    raiz.querySelectorAll('input[name="variavel"]').forEach((r) => r.addEventListener('change', () => { variavel = r.value; mostra(); }));
    barra.addEventListener('input', () => { para(); hora = dominio().horas[barra.value]; mostra(); });
    $('.prev-antes').addEventListener('click', () => { para(); vai(-1); });
    $('.prev-depois').addEventListener('click', () => { para(); vai(1); });
    botao.addEventListener('click', () => {
      if (tocando) { para(); return; }
      tocando = true;
      botao.querySelector('span').textContent = T.pausar;
      botao.classList.add('tocando');
      quadroSeguinte();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) para(); });
    raiz.classList.remove('sem-dados');
    mostra();
  }

  fetch(`${base}rodada.json`, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { dados = d; comeca(); })
    .catch(() => { aviso.textContent = T.vazio; aviso.hidden = false; quadro.classList.remove('carregando'); });
})();
