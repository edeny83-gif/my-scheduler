// 바탕화면 포스트잇 창 관리(notes.js) 시험: 가짜 창·가짜 저장소로 열기·닫기·자리 정하기를 확인한다.
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const { createNotes, nextSpot, fits, SIZE } = require('../notes');
const { MemoStore } = require('../memo-core');

const WA = { x: 0, y: 0, width: 1920, height: 1040 };
const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

// 1) 자리 정하기: 달력 위젯과 다른 포스트잇을 피한다
{
  const widget = { x: 0, y: 0, width: 600, height: 700 };
  const a = nextSpot([], WA, [widget]);
  assert.ok(!overlaps(a, widget), '위젯과 겹치지 않음');
  const b = nextSpot([a], WA, [widget]);
  assert.ok(!overlaps(a, b) && !overlaps(b, widget), '두 번째 포스트잇도 겹치지 않음');
  assert.strictEqual(a.width, SIZE.width);
  assert.ok(fits(a, [WA]));
  assert.ok(!fits({ x: 3000, y: 10, width: 230, height: 210 }, [WA]), '떼어 낸 모니터 자리는 버림');
  assert.ok(!fits({ x: 10, y: 10, width: 20, height: 20 }, [WA]), '너무 작은 크기는 버림');
}

// 2) 메모 목록에 맞춰 창 열기·닫기
class FakeWin extends EventEmitter {
  constructor(rect, memo) { super(); this.rect = { ...rect }; this.memo = memo; this.destroyed = false; this.focused = false; this.sent = []; this.sunk = 0;
    this.webContents = { send: (ch, m) => this.sent.push([ch, m]) }; setImmediate(() => this.emit('ready-to-show')); }
  isDestroyed() { return this.destroyed; }
  isFocused() { return this.focused; }
  getBounds() { return { ...this.rect }; }
  show() {} showInactive() {} moveTop() {}
  focus() { this.focused = true; }
  close() { this.destroyed = true; this.emit('closed'); }
}

(async () => {
  const memos = new MemoStore();
  let saved = null;
  const created = [];
  const notes = createNotes({
    memos,
    createWindow: (rect, memo) => { const w = new FakeWin(rect, memo); created.push(w); return w; },
    workAreas: () => [WA],
    avoid: () => [{ x: 1300, y: 0, width: 620, height: 700 }],
    loadLayout: () => { throw new Error('없음'); },
    saveLayout: (o) => { saved = JSON.parse(JSON.stringify(o)); },
    sink: (w) => { w.sunk++; },
  });
  memos.on('change', () => notes.sync());

  const a = notes.create({ text: '' });
  assert.strictEqual(notes.count(), 1);
  await new Promise((r) => setImmediate(r));
  assert.ok(created[0].focused, '새 메모는 바로 적을 수 있게 앞으로');

  memos.add({ text: '폰에서 쓴 메모' }); // 다른 기기에서 온 메모처럼
  assert.strictEqual(notes.count(), 2, '새 메모가 생기면 창이 하나 더');
  await new Promise((r) => setImmediate(r));
  assert.ok(created[1].sunk > 0 && !created[1].focused, '다른 기기에서 온 메모는 조용히 바탕화면 위에');
  assert.ok(!overlaps(created[0].rect, created[1].rect), '두 포스트잇이 겹치지 않음');

  memos.update(a, { text: '급한 일' });
  assert.ok(created[0].sent.some(([ch, m]) => ch === 'memo' && m.text === '급한 일'), '바뀐 글을 창에 알림');

  created[0].rect = { x: 500, y: 800, width: 260, height: 200 };
  created[0].emit('moved');
  memos.setDone(a, true);
  assert.ok(created[0].destroyed && notes.count() === 1, '마무리하면 창이 닫힘');

  memos.setDone(a, false);
  assert.strictEqual(notes.count(), 2, '되살리면 다시 붙음');
  assert.deepStrictEqual(created[2].rect, { x: 500, y: 800, width: 260, height: 200 }, '되살리면 옮겨 둔 자리로');

  memos.remove([a]);
  assert.strictEqual(notes.count(), 1, '지우면 창이 닫힘');
  notes.dispose();
  assert.ok(saved && !(a in saved), '지운 메모의 자리 기록은 버림');
  console.log('notes.test.js: 모두 통과');
})().catch((e) => { console.error(e); process.exit(1); });
