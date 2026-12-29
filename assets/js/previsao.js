// Visualizador da previsão: lê o rodada.json de cada fonte de mapas e mostra as figuras de hora em hora.
// A fonte principal é o data-base do elemento #previsao (WRF, tempo). Um fieldset com data-fonte traz
// variáveis de outra fonte (quimica-dados/, WRF-Chem); as áreas cujo label tem data-fonte valem só para
// ela. Ao trocar de fonte, o mapa mantém o horário. data-area e data-variavel escolhem o mapa inicial.
(function () {
  const raiz = document.getElementById('previsao');
  if (!raiz) return;
  const en = document.documentElement.lang === 'en';
  const principal = raiz.dataset.base;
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
  const fontes = {}, ultimaArea = {};
  let fonte, dados, area, variavel, hora, pedido = 0, tocando = false, relogio;

  const formata = (d, o) => new Intl.DateTimeFormat(local, { timeZone: fuso, ...o }).format(d);
  const instante = (h) => new Date(Date.parse(dados.inicio) + h * 3600e3);
  const dominio = () => dados.dominios.find((d) => d.id === area);
  const url = (h) => `${fonte}${area}/${variavel}/${String(h).padStart(3, '0')}.webp?v=${dados.versao || dados.rodada}`;
  const fonteDe = (el) => el.closest('[data-fonte]')?.dataset.fonte || principal;
  const entrada = (nome, valor, f = fonte) =>
    [...raiz.querySelectorAll(`input[name="${nome}"]`)].find((r) => r.value === valor && fonteDe(r) === f);
  const fonteDaVariavel = (v) => {
    const r = [...raiz.querySelectorAll('input[name="variavel"]')].find((x) => x.value === v);
    return r && fonteDe(r);
  };
  const rotulo = (nome, valor) => entrada(nome, valor)?.dataset.nome || valor;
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

  function escolheArea(preferida) {
    const tem = (a) => a && dados.dominios.some((d) => d.id === a) && entrada('area', a);
    return [preferida, ultimaArea[fonte], fonte === principal && raiz.dataset.area].find(tem) || dados.dominios[0].id;
  }

  // mostra só as áreas da fonte atual
  function mostraAreas() {
    raiz.querySelectorAll('input[name="area"]').forEach((r) => {
      const l = r.closest('label');
      l.hidden = fonteDe(r) !== fonte || !dados.dominios.some((d) => d.id === r.value);
      r.checked = !l.hidden && r.value === area;
    });
  }

  function mostraRodada() {
    // a data da rodada em UTC, como no FTP (a de 00 UTC começa às 21h da véspera em Santarém)
    const inicio = new Date(dados.inicio), curto = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
    const dia = new Intl.DateTimeFormat(local, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(inicio);
    const pronto = new Date(dados.pronto);  // hora em que o pacote ficou pronto no laboratório
    const nome = [...raiz.querySelectorAll('fieldset[data-rotulo]')].find((f) => f.dataset.fonte === fonte)?.dataset.rotulo;
    document.getElementById('prev-rodada').textContent = (nome ? `${nome} · ` : '') +
      T.rodada(dia, dados.inicio.slice(11, 13), formata(inicio, curto)) +
      (dados.pronto && !isNaN(pronto) ? T.publicada(formata(pronto, curto)) : '');
    const a = $('.prev-antiga');
    a.textContent = T.antiga;
    a.hidden = (Date.now() - Date.parse(dados.inicio)) / 3600e3 <= 36;
  }

  function usaFonte(f, preferida) {
    if (fonte) ultimaArea[fonte] = area;
    fonte = f;
    dados = fontes[f];
    area = escolheArea(preferida);
    mostraAreas();
    mostraRodada();
  }

  function trocaVariavel(v) {
    const f = fonteDaVariavel(v);
    if (!fontes[f]) return false;  // seção de uma fonte que não carregou (fica escondida)
    if (f !== fonte) {
      const t = instante(hora).getTime();  // mantém o horário do mapa ao trocar de modelo
      usaFonte(f);
      hora = maisPerto((t - Date.parse(dados.inicio)) / 3600e3);
      montaDias();
    }
    variavel = v;
    return mostra();
  }

  function comeca() {
    const p = new URLSearchParams(location.hash.slice(1));
    // esconde as variáveis que a rodada não tem e as seções que ficaram vazias (fonte fora do ar)
    raiz.querySelectorAll('input[name="variavel"]').forEach((r) => {
      r.closest('label').hidden = !fontes[fonteDe(r)]?.variaveis.includes(r.value);
    });
    raiz.querySelectorAll('.prev-escolhas fieldset').forEach((f) => {
      if (f.querySelector('input[name="variavel"]')) f.hidden = [...f.querySelectorAll('label')].every((l) => l.hidden);
    });
    const existe = (v) => v && fontes[fonteDaVariavel(v)]?.variaveis.includes(v);
    variavel = [p.get('mapa'), raiz.dataset.variavel].find(existe) ||
      [...raiz.querySelectorAll('input[name="variavel"]')].map((r) => r.value).find(existe);
    usaFonte(fonteDaVariavel(variavel), p.get('area'));
    const agora = (Date.now() - Date.parse(dados.inicio)) / 3600e3;
    hora = maisPerto(/^\d+$/.test(p.get('h') || '') ? Number(p.get('h')) : agora);
    entrada('variavel', variavel).checked = true;
    montaDias();
    raiz.querySelectorAll('input[name="area"]').forEach((r) => r.addEventListener('change', () => {
      area = r.value; hora = maisPerto(hora); montaDias(); mostra();
    }));
    raiz.querySelectorAll('input[name="variavel"]').forEach((r) => r.addEventListener('change', () => trocaVariavel(r.value)));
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

  const lista = [principal, ...[...raiz.querySelectorAll('fieldset[data-fonte]')].map((f) => f.dataset.fonte)];
  Promise.all(lista.map((f) => fetch(`${f}rodada.json`, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { fontes[f] = d; }, () => {})))  // uma fonte fora do ar só esconde as suas variáveis
    .then(() => { if (!Object.keys(fontes).length) throw new Error('sem dados'); comeca(); })
    .catch(() => { aviso.textContent = T.vazio; aviso.hidden = false; quadro.classList.remove('carregando'); });
})();
