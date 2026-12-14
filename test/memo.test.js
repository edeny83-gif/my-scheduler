// 포스트잇 메모 시험 — 가짜 Firestore로 PC·폰이 메모를 주고받는지 확인. PC·폰 프로젝트에서 같은 파일을 쓴다.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = fs.existsSync(path.join(__dirname, '../memo-core.js')) ? '..' : '../src/core';
const { MemoStore, listenMemos, pushMemos, toRemoteMemo, fromRemoteMemo, cleanMemo, memoTitle, MEMO_COLORS } = require(`${root}/memo-core`);
const { SyncEngine } = require(`${root}/sync-core`);
const ok = (m) => console.log('  ✓', m);
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

let clock = 5_000_000;
const tick = () => ++clock;

class Backend {
  constructor() { this.docs = new Map(); this.subs = new Set(); this.paths = new Set(); }
  fsFor(dev) {
    const be = this;
    const snapOf = (changed, fromCache) => ({
      metadata: { fromCache }, docChanges: () => changed,
      forEach: (fn) => { for (const [id, data] of be.docs) fn({ id, data: () => data }); },
    });
    return {
      collection: (db, ...s) => { be.paths.add(s.join('/')); return { path: s.join('/') }; },
      doc: (db, ...s) => ({ path: s.join('/'), id: s[s.length - 1] }),
      onSnapshot(col, opts, next) {
        const sub = { dev, next, snapOf };
        be.subs.add(sub);
        next(snapOf([1], true));
        if (dev.online) setImmediate(() => next(snapOf([...be.docs.keys()], false)));
        return () => be.subs.delete(sub);
      },
      writeBatch: () => {
        const ops = [];
        return {
          set: (ref, data) => { be.paths.add(ref.path); ops.push([ref.id, JSON.parse(JSON.stringify(data))]); },
          commit: async () => {
            if (!dev.online) { const e = new Error('offline'); e.code = 'unavailable'; throw e; }
            for (const [id, data] of ops) be.docs.set(id, data);
            for (const s of be.subs) if (s.dev.online) setImmediate(() => s.next(s.snapOf(ops.map((o) => o[0]), false)));
          },
        };
      },
    };
  }
}
function device(be) {
  const dev = { online: true };
  const store = new MemoStore({ now: tick, persist: () => {} });
  const f = be.fsFor(dev);
  let h, unsub;
  const engine = new SyncEngine({ store, remote: { start: (x) => { h = x; }, push: (docs) => pushMemos(f, null, 'u1', docs) } });
  engine.start();
  return {
    store, dev,
    signIn() { unsub = listenMemos(f, null, 'u1', { onSnapshot: (d, m) => h.onSnapshot(d, m), onError: (e) => { throw e; } }); },
    goOnline() { dev.online = true; unsub(); engine.reset(); this.signIn(); },
    texts: () => store.list().map((m) => m.text).sort(),
  };
}

(async () => {
  console.log('메모 저장소');
  const s = new MemoStore({ now: tick, persist: () => {} });
  const a = s.add({ text: '  교무실에 서류 제출\r\n오늘까지 ', color: '#FFD0DC' });
  assert.strictEqual(s.get(a).text, '  교무실에 서류 제출\n오늘까지 ', '글은 그대로(줄바꿈만 통일)');
  assert.strictEqual(s.get(a).color, '#ffd0dc');
  const b = s.add({});
  assert.strictEqual(s.get(b).text, '', '빈 포스트잇도 붙일 수 있음');
  assert.strictEqual(s.get(b).color, MEMO_COLORS[0], '색을 안 주면 노랑');
  assert.strictEqual(cleanMemo({ color: '#123456' }).color, MEMO_COLORS[0], '정해진 색만');
  assert.strictEqual(cleanMemo({ text: 'x'.repeat(5000) }).text.length, 2000, '너무 긴 글은 자름');
  s.update(b, { text: '학부모 전화 회신' });
  assert.strictEqual(s.get(b).color, MEMO_COLORS[0], '글만 고치면 색은 그대로');
  assert.deepStrictEqual(s.list().map((m) => m.id), [a, b], '먼저 쓴 것부터');
  s.setDone(a);
  assert.deepStrictEqual(s.list().map((m) => m.id), [b], '마무리하면 붙은 목록에서 빠짐');
  assert.deepStrictEqual(s.doneList().map((m) => m.id), [a], '마무리한 목록으로');
  assert.ok(s.get(a).doneAt > 0);
  s.setDone(a, false);
  assert.strictEqual(s.get(a).doneAt, null); assert.strictEqual(s.list().length, 2, '되살리기');
  s.remove(a);
  assert.strictEqual(s.get(a), null); assert.strictEqual(s.allDocs().find((m) => m.id === a).deleted, true, '지우면 묘비');
  assert.throws(() => s.update(a, { text: 'x' }), /찾을 수 없/);
  assert.strictEqual(memoTitle({ text: '\n  첫 줄 \n둘째' }), '첫 줄');
  assert.strictEqual(memoTitle({ text: '' }), '(빈 메모)');
  assert.deepStrictEqual(fromRemoteMemo('z', toRemoteMemo({ text: 't', color: '#c9f2d0', done: true, doneAt: 9, createdAt: 1, updatedAt: 3 })),
    { id: 'z', text: 't', color: '#c9f2d0', done: true, doneAt: 9, createdAt: 1, updatedAt: 3, deleted: false }, '서버 형식 왕복');
  assert.ok(!Object.values(toRemoteMemo({ text: 'a' })).includes(undefined), '서버에 undefined를 보내지 않음');
  assert.strictEqual(fromRemoteMemo('', {}), null);
  const saved = new MemoStore({ now: tick, persist: () => {}, data: s.snapshot() });
  assert.deepStrictEqual(saved.list().map((m) => m.text), ['학부모 전화 회신'], '저장했다가 다시 읽기');
  const old = new MemoStore({ now: () => 9e12, persist: () => {}, data: { memos: [{ id: 'g', text: 'x', updatedAt: 1, deleted: true }, { id: 'h', text: 'y', updatedAt: 1 }] } });
  assert.deepStrictEqual(old.allDocs().map((d) => d.id), ['h'], '오래된 삭제 표시만 정리');
  ok('붙이기·고치기·마무리·되살리기·지우기·저장/읽기');

  const o = new MemoStore({ now: tick, persist: () => {}, data: { owner: 'old', memos: [{ id: 'k', text: 'k', updatedAt: tick() }] } });
  assert.strictEqual(o.claimOwner('new', 'p2'), false); assert.strictEqual(o.list().length, 1, '서버를 옮기면 메모 유지');
  assert.strictEqual(o.claimOwner('other', 'p2'), true); assert.strictEqual(o.list().length, 0, '같은 서버의 다른 계정이면 비움');
  ok('계정 전환은 일정과 같은 규칙');

  console.log('PC·폰 메모 동기화 (가짜 서버)');
  const be = new Backend();
  const pc = device(be), phone = device(be);
  pc.store.add({ text: 'PC 메모' });
  phone.store.add({ text: '폰에서 급한 메모', color: '#ffd0dc' });
  pc.signIn(); phone.signIn(); await settle();
  assert.deepStrictEqual(pc.texts(), ['PC 메모', '폰에서 급한 메모']);
  assert.deepStrictEqual(phone.texts(), pc.texts());
  assert.ok([...be.paths].every((p) => p.startsWith('users/u1/memos')), '메모는 users/{uid}/memos에만 저장');
  ok('로그인하면 양쪽 메모가 합쳐짐');

  const pm = phone.store.list().find((m) => m.text === '폰에서 급한 메모');
  pc.store.setDone(pm.id); await settle();
  assert.ok(!phone.texts().includes('폰에서 급한 메모'), 'PC에서 마무리하면 폰에서도 마무리');
  assert.strictEqual(phone.store.doneList()[0].id, pm.id);
  const added = phone.store.add({ text: '새 메모' }); await settle();
  assert.ok(pc.store.get(added), '폰에서 쓴 메모가 PC로');
  ok('마무리·새 메모가 상대 기기에 반영');

  phone.dev.online = false;
  phone.store.update(added, { text: '폰 오프라인 수정' }); await settle();
  pc.store.update(added, { text: 'PC가 나중에 수정' }); await settle();
  phone.goOnline(); await settle();
  assert.strictEqual(phone.store.get(added).text, 'PC가 나중에 수정', '더 늦게 고친 쪽이 이김');
  assert.strictEqual(Object.keys(phone.store.dirty).length, 0);
  pc.dev.online = false; pc.store.remove(added); await settle(); pc.goOnline(); await settle();
  assert.strictEqual(phone.store.get(added), null, '오프라인 삭제도 전달');
  assert.deepStrictEqual(phone.texts(), pc.texts());
  ok('오프라인 수정·삭제도 연결되면 맞춰짐');

  console.log('\n모든 메모 시험 통과');
})().catch((e) => { console.error('\n실패:', e); process.exit(1); });
