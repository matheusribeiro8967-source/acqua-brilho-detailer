const $ = (s) => document.querySelector(s);
let cfg, servico = null, hora = null;

const fmtData = (d) => d.split('-').reverse().join('/');

async function init() {
  cfg = await (await fetch('/api/config')).json();
  document.title = cfg.nome + ' | Estética Automotiva';
  $('#brandName').textContent = cfg.nome;
  $('#footName').textContent = cfg.nome;
  $('#footAddr').textContent = cfg.endereco;
  $('#footInsta').textContent = cfg.instagram;
  $('#footHours').textContent = cfg.abre + ' às ' + cfg.fecha;
  $('#wppFloat').href = 'https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent('Olá! Gostaria de mais informações.');

  $('#servicesGrid').innerHTML = cfg.servicos.map(s => `
    <article class="service reveal">
      <div class="ico">${s.icone}</div><h3>${s.nome}</h3><p>${s.desc}</p>
      <div class="foot-s"><span class="price">${s.preco}</span><button data-id="${s.id}">Agendar</button></div>
    </article>`).join('');
  $('#serviceChips').innerHTML = cfg.servicos.map(s => `<button type="button" class="chip" data-id="${s.id}">${s.nome}</button>`).join('');

  document.querySelectorAll('.service button').forEach(b => b.onclick = () => { escolher(b.dataset.id); location.hash = '#agendar'; });
  document.querySelectorAll('.chip').forEach(c => c.onclick = () => escolher(c.dataset.id));

  const hoje = new Date(); hoje.setMinutes(hoje.getMinutes() - hoje.getTimezoneOffset());
  $('#data').min = hoje.toISOString().slice(0, 10);
  $('#data').onchange = carregarHorarios;
  ['nome', 'telefone', 'carro', 'placa', 'obs'].forEach(id => $('#' + id).addEventListener('input', resumo));

  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: .12 });
  document.querySelectorAll('.reveal,.step,.section h2').forEach(el => { el.classList.add('reveal'); io.observe(el); });
}

function escolher(id) {
  servico = cfg.servicos.find(s => s.id === id);
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.id === id));
  resumo();
}

async function carregarHorarios() {
  const data = $('#data').value; hora = null; $('#dateMsg').textContent = '';
  if (!data) return;
  const r = await (await fetch('/api/horarios?data=' + data)).json();
  if (r.fechado) { $('#slots').innerHTML = '<p class="muted">Fechado neste dia. Escolha outra data.</p>'; return; }
  $('#slots').innerHTML = r.horarios.map(h => `<button type="button" class="slot" data-h="${h.hora}" ${h.livre ? '' : 'disabled'}>${h.hora}</button>`).join('');
  document.querySelectorAll('.slot').forEach(b => b.onclick = () => {
    hora = b.dataset.h;
    document.querySelectorAll('.slot').forEach(x => x.classList.toggle('on', x === b));
    resumo();
  });
  resumo();
}

function resumo() {
  const el = $('#summary');
  if (!servico) { el.style.display = 'none'; return; }
  const d = $('#data').value;
  el.style.display = 'block';
  el.innerHTML = `<b>${servico.nome}</b> · ${servico.preco}` + (d ? ` · ${fmtData(d)}` : '') + (hora ? ` às ${hora}` : '');
}

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#error'); err.textContent = '';
  const body = { servicoId: servico && servico.id, data: $('#data').value, hora,
    nome: $('#nome').value.trim(), telefone: $('#telefone').value.trim(),
    carro: $('#carro').value.trim(), placa: $('#placa').value.trim(), obs: $('#obs').value.trim() };
  if (!servico) return err.textContent = 'Escolha um serviço.';
  if (!body.data) return err.textContent = 'Escolha uma data.';
  if (!hora) return err.textContent = 'Escolha um horário.';
  if (!body.nome || !body.telefone || !body.carro) return err.textContent = 'Preencha nome, WhatsApp e carro.';
  const btn = $('#submitBtn'); btn.disabled = true; btn.textContent = 'Enviando...';
  try {
    const res = await fetch('/api/agendar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json();
    if (!res.ok) { err.textContent = j.erro || 'Erro ao agendar.'; carregarHorarios(); }
    else { btn.textContent = 'Agendado! Abrindo WhatsApp...'; window.location.href = j.whatsapp; return; }
  } catch { err.textContent = 'Falha de conexão. Tente novamente.'; }
  btn.disabled = false; btn.textContent = 'Confirmar e enviar no WhatsApp';
});

init();
