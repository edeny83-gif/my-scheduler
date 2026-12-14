// 바탕화면 포스트잇: 붙어 있는(마무리 전) 메모마다 작은 창을 하나씩 띄운다.
//  · 창은 평소 바탕화면 바로 위(다른 창 아래)에 머문다(pin.toBottom). 누르면 앞으로 와서 바로 적을 수 있고, 다른 곳을 누르면 다시 내려간다.
//  · 메모 내용은 memo-core.js(MemoStore, 폰과 동기화)에, 붙인 위치·크기는 이 PC 전용 memo-layout.json에 둔다.
//  · 마무리하거나 지운 메모, 다른 기기에서 마무리한 메모의 창은 닫는다. 폰에서 새로 쓴 메모는 빈자리에 새 창으로 붙는다.
// Electron·Windows 호출은 주입받는다 → test/notes.test.js가 가짜 창으로 시험한다.
const SIZE = { width: 230, height: 210 };
const MIN = { width: 160, height: 120 };
const GAP = 14;

const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const inside = (r, wa) => r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width && r.y + r.height <= wa.y + wa.height;

/** 새 포스트잇 자리: 화면 왼쪽 위부터 아래·오른쪽으로 칸을 훑어 다른 포스트잇·피할 영역(달력 위젯)과 겹치지 않는 첫 칸. 없으면 계단식 */
function nextSpot(taken, workArea, avoid = [], size = SIZE) {
  const wa = workArea;
  const busy = [...taken, ...avoid];
  for (let x = wa.x + 24; x + size.width <= wa.x + wa.width - 8; x += size.width + GAP) {
    for (let y = wa.y + 24; y + size.height <= wa.y + wa.height - 8; y += size.height + GAP) {
      const r = { x, y, ...size };
      if (!busy.some((b) => overlaps(r, b))) return r;
    }
  }
  const k = taken.length % 10;
  return { x: wa.x + 40 + k * 28, y: wa.y + 40 + k * 28, ...size };
}

/** 저장된 자리가 지금 화면 안에 있는지(모니터를 떼었거나 해상도가 바뀌면 새 자리로) */
function fits(r, workAreas) {
  return !!r && Number.isFinite(r.x) && Number.isFinite(r.y) && r.width >= MIN.width && r.height >= MIN.height
    && workAreas.some((wa) => inside({ x: r.x + 20, y: r.y + 20, width: Math.min(r.width, 60), height: 20 }, wa));
}

/**
 * deps: { memos(MemoStore), createWindow(rect, memo) → BrowserWindow, workAreas() → [{x,y,width,height}],
 *         avoid() → [rect](달력 위젯), loadLayout() → {id:rect}, saveLayout(obj), sink(win), log }
 */
function createNotes(deps) {
  const { memos, createWindow, workAreas, avoid = () => [], loadLayout, saveLayout, sink = () => {}, log = () => {} } = deps;
  const wins = new Map(); // id → win
  let layout = {};
  try { layout = loadLayout() || {}; } catch { layout = {}; }
  let saveTimer = null;
  const persist = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { saveLayout(layout); } catch (e) { log('메모 위치 저장 실패', e); } }, 400); };
  const alive = (w) => w && !w.isDestroyed();

  function rectFor(id) {
    if (fits(layout[id], workAreas())) return layout[id];
    const taken = [...wins.entries()].filter(([k, w]) => k !== id && alive(w)).map(([, w]) => w.getBounds());
    const r = nextSpot(taken, workAreas()[0], avoid());
    layout[id] = r;
    persist();
    return r;
  }

  function open(memo, { focus = false } = {}) {
    let w = wins.get(memo.id);
    if (!alive(w)) {
      w = createWindow(rectFor(memo.id), memo);
      wins.set(memo.id, w);
      const remember = () => { if (alive(w)) { layout[memo.id] = w.getBounds(); persist(); } };
      w.on('moved', remember);
      w.on('resized', remember);
      w.on('blur', () => setTimeout(() => { if (alive(w) && !w.isFocused()) sink(w); }, 150)); // 다른 곳을 누르면 다시 바탕화면 위로
      w.on('closed', () => { if (wins.get(memo.id) === w) wins.delete(memo.id); });
      w.once('ready-to-show', () => {
        if (!alive(w)) return;
        if (focus) { w.show(); w.focus(); } else { w.showInactive(); sink(w); }
      });
    } else if (focus) { w.show(); w.focus(); }
    return w;
  }

  /** 메모 목록에 맞춰 창을 열고 닫는다(메모가 바뀔 때마다) */
  function sync() {
    const active = memos.list();
    const ids = new Set(active.map((m) => m.id));
    for (const [id, w] of wins) if (!ids.has(id)) { wins.delete(id); if (alive(w)) w.close(); }
    for (const m of active) {
      const w = wins.get(m.id);
      if (alive(w)) w.webContents.send('memo', m); else open(m);
    }
    // 완전히 지운 메모의 자리 기록은 버린다(마무리한 메모는 되살리면 같은 자리로)
    let dropped = false;
    for (const id of Object.keys(layout)) if (!memos.get(id)) { delete layout[id]; dropped = true; }
    if (dropped) persist();
  }

  return {
    sync,
    /** 새 포스트잇을 붙이고 바로 적을 수 있게 앞으로 */
    create(init = {}) { const id = memos.add(init); open(memos.get(id), { focus: true }); return id; },
    /** 이 메모의 포스트잇을 앞으로(메모 모아보기에서 누름) */
    show(id) { const m = memos.get(id); if (m && !m.done) open(m, { focus: true }); },
    /** 모든 포스트잇을 잠깐 앞으로 */
    showAll() { for (const w of wins.values()) if (alive(w)) { w.showInactive(); w.moveTop(); } setTimeout(() => { for (const w of wins.values()) if (alive(w) && !w.isFocused()) sink(w); }, 4000); },
    /** 다른 창 아래로 다시 내리기 */
    sinkAll() { for (const w of wins.values()) if (alive(w) && !w.isFocused()) sink(w); },
    count: () => wins.size,
    windows: () => wins,
    layout: () => layout,
    dispose() { clearTimeout(saveTimer); try { saveLayout(layout); } catch {} },
  };
}

module.exports = { createNotes, nextSpot, fits, SIZE, MIN };
