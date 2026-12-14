// 메모 모아보기: 붙어 있는 메모(앞으로 보기·마무리)와 마무리한 메모(되살리기·지우기)
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
const when = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

function row(m, buttons, note) {
  const li = document.createElement('li');
  const chip = document.createElement('span'); chip.className = 'chip'; chip.style.background = m.color;
  const txt = document.createElement('div'); txt.className = 'txt'; txt.textContent = m.text.trim() || '(빈 메모)';
  const sm = document.createElement('small'); sm.textContent = note; txt.append(sm);
  const acts = document.createElement('div'); acts.className = 'acts';
  for (const [label, fn, cls] of buttons) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.onclick = fn; acts.append(b);
  }
  li.append(chip, txt, acts);
  return li;
}

function render({ active = [], done = [] }) {
  $('#nActive').textContent = `(${active.length})`;
  $('#nDone').textContent = `(${done.length})`;
  $('#active').replaceChildren(...active.map((m) => row(m, [
    ['보기', () => api.memoShow(m.id)],
    ['✓ 마무리', () => api.memoDone(m.id, true), 'ok'],
  ], `${when(m.createdAt)}에 붙임`)));
  $('#done').replaceChildren(...done.map((m) => row(m, [
    ['되살리기', () => api.memoDone(m.id, false)],
    ['지우기', () => { if (confirm('이 메모를 완전히 지울까요?')) api.memoRemove(m.id); }],
  ], `${when(m.doneAt || m.updatedAt)}에 마무리`)));
  $('#activeEmpty').hidden = active.length > 0;
  $('#doneEmpty').hidden = done.length > 0;
  $('#showAll').disabled = !active.length;
  $('#clearDone').disabled = !done.length;
}

$('#new').onclick = () => api.memoNew();
$('#showAll').onclick = () => api.memoShowAll();
$('#clearDone').onclick = () => { if (confirm('마무리한 메모를 모두 지울까요? 폰에서도 지워져요.')) api.memoClearDone(); };
api.on('memos', render);
api.memoList().then(render);
