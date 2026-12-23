const express = require('express');
const fs = require('fs');
const path = require('path');
const app = express();
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const DB = path.join(__dirname, 'data', 'agendamentos.json');
fs.mkdirSync(path.dirname(DB), { recursive: true });
if (!fs.existsSync(DB)) fs.writeFileSync(DB, '[]');
const read = () => { try { return JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { return []; } };
const write = (d) => fs.writeFileSync(DB, JSON.stringify(d, null, 2));

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function gerarHorarios() {
  const [ah, am] = config.horario.abre.split(':').map(Number);
  const [fh, fm] = config.horario.fecha.split(':').map(Number);
  const step = config.horario.intervaloMin;
  const out = [];
  for (let m = ah * 60 + am; m + step <= fh * 60 + fm; m += step) {
    out.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  }
  return out;
}
const diaFechado = (data) => config.horario.diasFechados.includes(new Date(data + 'T12:00:00').getDay());
const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(d + 'T12:00:00'));

app.get('/api/config', (req, res) => {
  res.json({ nome: config.nome, slogan: config.slogan, whatsapp: config.whatsapp,
    instagram: config.instagram, endereco: config.endereco,
    diasFechados: config.horario.diasFechados, servicos: config.servicos,
    abre: config.horario.abre, fecha: config.horario.fecha });
});

app.get('/api/horarios', (req, res) => {
  const { data } = req.query;
  if (!dataValida(data)) return res.status(400).json({ erro: 'Data inválida' });
  if (diaFechado(data)) return res.json({ fechado: true, horarios: [] });
  const ocupados = read().filter(a => a.data === data).map(a => a.hora);
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const agora = new Date().toLocaleTimeString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 5);
  const horarios = gerarHorarios().map(h => ({
    hora: h,
    livre: !ocupados.includes(h) && !(data < hoje) && !(data === hoje && h <= agora)
  }));
  res.json({ fechado: false, horarios });
});

app.post('/api/agendar', (req, res) => {
  const { nome, telefone, carro, placa, servicoId, data, hora, obs } = req.body || {};
  const servico = config.servicos.find(s => s.id === servicoId);
  if (!nome || !telefone || !carro || !servico || !dataValida(data) || !hora)
    return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios.' });
  if (diaFechado(data) || !gerarHorarios().includes(hora))
    return res.status(400).json({ erro: 'Horário indisponível.' });
  const lista = read();
  if (lista.some(a => a.data === data && a.hora === hora))
    return res.status(409).json({ erro: 'Esse horário acabou de ser reservado. Escolha outro.' });
  const item = { id: Date.now(), nome: String(nome).slice(0, 80), telefone: String(telefone).slice(0, 25),
    carro: String(carro).slice(0, 60), placa: String(placa || '').slice(0, 10).toUpperCase(),
    servico: servico.nome, data, hora, obs: String(obs || '').slice(0, 300), criado: new Date().toISOString() };
  lista.push(item); write(lista);
  const [y, m, d] = data.split('-');
  const msg = `*Novo agendamento - ${config.nome}*\n\n` +
    `👤 Cliente: ${item.nome}\n📱 Telefone: ${item.telefone}\n🚗 Carro: ${item.carro}` +
    (item.placa ? ` (${item.placa})` : '') + `\n🧽 Serviço: ${item.servico}\n📅 Data: ${d}/${m}/${y}\n⏰ Horário: ${hora}` +
    (item.obs ? `\n📝 Obs: ${item.obs}` : '');
  res.json({ ok: true, whatsapp: `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(msg)}` });
});

app.get('/api/admin', (req, res) => {
  const senha = process.env.ADMIN_PASS;
  if (!senha || req.query.senha !== senha) return res.status(401).json({ erro: 'Não autorizado' });
  res.json(read().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Site rodando em http://localhost:' + PORT));
