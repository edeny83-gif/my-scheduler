// 바탕화면 포스트잇 한 장. 주소의 ?id= 가 어떤 메모인지 알려 준다. 글은 적는 대로(0.5초 뒤) 저장된다.
const $ = (s) => document.querySelector(s);
const id = new URLSearchParams(location.search).get('id');
const ta = $('#text');
let colors = ['#fff3a3'];
let memo = null;
let dirty = false;
let timer = null;

function apply(m) {
  if (!m || m.id !== id) return;
  memo = m;
  document.documentElement.style.setProperty('--paper', m.color);
  const i = colors.indexOf(m.color);
  document.documentElement.style.setProperty('--next', colors[(i + 1) % colors.length]);
  if (!dirty && ta.value !== m.text) ta.value = m.text; // 적는 중이면 덮어쓰지 않는다
  document.title = (m.text.split('\n').find((s) => s.trim()) || '메모').slice(0, 30);
}
async function flush() {
  clearTimeout(timer);
  if (!dirty) return;
  dirty = false;
  try { await api.memoUpdate(id, { text: ta.value }); } catch { /* 이미 지워진 메모 */ }
}

ta.addEventListener('input', () => { dirty = true; clearTimeout(timer); timer = setTimeout(flush, 500); });
ta.addEventListener('blur', flush);
window.addEventListener('blur', async () => {
  await flush();
  if (!ta.value.trim()) api.memoRemove(id); // 아무것도 안 적고 다른 곳을 누르면 빈 포스트잇은 떼어 낸다
});
window.addEventListener('focus', () => ta.focus());
$('#color').onclick = () => {
  if (!memo) return;
  const next = colors[(colors.indexOf(memo.color) + 1) % colors.length];
  api.memoUpdate(id, { color: next });
};
$('#new').onclick = () => api.memoNew();
$('#done').onclick = async () => {
  await flush();
  document.body.classList.add('leaving');
  setTimeout(() => api.memoDone(id, true), 220);
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { flush(); ta.blur(); }
});

api.on('memo', apply);
api.memoGet(id).then((r) => { colors = r.colors || colors; apply(r.memo); if (r.memo && !r.memo.text) ta.focus(); });
