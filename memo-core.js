'use strict';
// 포스트잇 메모 — PC(Electron)와 폰(React Native)이 똑같이 쓰는 파일(PC는 저장소 맨 위 memo-core.js). 외부 의존성 없음.
//
// 메모 = 급하게 적어 두는 짧은 글. PC에서는 바탕화면에 포스트잇처럼 붙고, 폰에서는 메모 화면에 모인다.
// 서버 경로 users/{uid}/memos/{id} (일정과 따로). 동기화 규칙은 일정과 같다(sync-core.js):
//  · updatedAt이 큰 쪽이 이긴다 · 삭제는 deleted:true(묘비) · 못 올린 변경은 dirty에 적어 두고 서버의 첫 응답 뒤에 올린다.
// "마무리"(done:true)는 지우지 않고 마무리한 메모 목록으로 옮긴다 → 되살리거나 완전히 지울 수 있다.
// 붙인 위치·크기는 PC마다 다르므로 여기(동기화)에 넣지 않고 PC 쪽 memo-layout.json에 둔다.

const { mergeRemote } = require('./sync-core');

const DAY = 86_400_000;
const MAX_TEXT = 2000;
// 포스트잇 색: 노랑 · 분홍 · 연두 · 하늘 · 주황 (첫 번째가 기본)
const MEMO_COLORS = ['#fff3a3', '#ffd0dc', '#c9f2d0', '#cfe6ff', '#ffe0b8'];

/** 저장 전 정리. 글은 비어 있어도 된다(PC에서 빈 포스트잇을 먼저 붙이고 적는다) */
function cleanMemo(m) {
  const o = {};
  if ('text' in m) o.text = String(m.text ?? '').replace(/\r\n?/g, '\n').slice(0, MAX_TEXT);
  if ('color' in m) o.color = MEMO_COLORS.includes(String(m.color || '').toLowerCase()) ? String(m.color).toLowerCase() : MEMO_COLORS[0];
  return o;
}

/** 이 기기의 메모 → 서버 문서 (모두 기본 타입) */
function toRemoteMemo(d) {
  return {
    text: String(d.text ?? ''), color: d.color || MEMO_COLORS[0], done: !!d.done, doneAt: d.doneAt == null ? null : Number(d.doneAt),
    createdAt: Number(d.createdAt) || 0, updatedAt: Number(d.updatedAt) || 0, deleted: !!d.deleted,
  };
}
/** 서버 문서 → 이 기기의 메모. 못 쓰는 문서는 null */
function fromRemoteMemo(id, x) {
  if (!id || !x || typeof x !== 'object') return null;
  const updatedAt = Number(x.updatedAt) || 0;
  return {
    id, ...cleanMemo({ text: x.text, color: x.color }), done: !!x.done, doneAt: x.doneAt == null ? null : Number(x.doneAt) || null,
    createdAt: Number(x.createdAt) || updatedAt, updatedAt, deleted: !!x.deleted,
  };
}

/** 이 기기의 메모 저장소 (PC는 memos.json 파일, 폰은 AsyncStorage에 persist 함수로 저장). SyncEngine에 그대로 넣을 수 있다 */
class MemoStore {
  constructor({ data, persist, now = Date.now, newId } = {}) {
    this.now = now;
    this._persist = persist || (() => {});
    this._id = newId || (() => `m${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`);
    this.handlers = { change: new Set(), 'local-write': new Set() };
    this.hydrate(data, false);
  }
  hydrate(data, emit = true) {
    this.map = new Map();
    const d = data && typeof data === 'object' ? data : {};
    this.owner = d.owner || null;
    this.project = d.project || null;
    this.dirty = d.dirty && typeof d.dirty === 'object' ? { ...d.dirty } : {};
    const cutoff = this.now() - 180 * DAY; // 오래된 삭제 표시는 이 기기에서만 정리
    for (const raw of Array.isArray(d.memos) ? d.memos : []) {
      const doc = raw && fromRemoteMemo(raw.id, raw);
      if (!doc) continue;
      if (doc.deleted && doc.updatedAt < cutoff && !this.dirty[doc.id]) continue;
      this.map.set(doc.id, doc);
    }
    if (emit) this._emitChange();
  }
  on(event, fn) { this.handlers[event].add(fn); return () => this.handlers[event].delete(fn); }
  _emitChange() { const l = this.list(); for (const fn of this.handlers.change) fn(l); }
  _emitLocal(docs) { for (const fn of this.handlers['local-write']) fn(docs); }
  snapshot() { return { version: 1, owner: this.owner, ...(this.project ? { project: this.project } : {}), dirty: this.dirty, memos: [...this.map.values()] }; }
  _save(emit = true) {
    try {
      const r = this._persist(this.snapshot());
      if (r && typeof r.catch === 'function') r.catch((e) => console.warn('메모 저장 실패', e));
    } catch (e) { console.warn('메모 저장 실패', e); }
    if (emit) this._emitChange();
  }
  _stamp(old) { return Math.max(this.now(), (old ? old.updatedAt : 0) + 1); }
  _wrote(docs) { for (const d of docs) this.dirty[d.id] = d.updatedAt; this._save(); this._emitLocal(docs); }
  _put(id, patch) {
    const old = this.map.get(id);
    if (!old || old.deleted) throw new Error('메모를 찾을 수 없습니다');
    const doc = { ...old, ...patch, id, updatedAt: this._stamp(old) };
    this.map.set(id, doc);
    this._wrote([doc]);
    return doc;
  }

  /** 붙어 있는(마무리 전) 메모. 먼저 쓴 것부터 */
  list() { return [...this.map.values()].filter((d) => !d.deleted && !d.done).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)); }
  /** 마무리한 메모. 최근에 마무리한 것부터 */
  doneList() { return [...this.map.values()].filter((d) => !d.deleted && d.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)); }
  get(id) { const d = this.map.get(id); return d && !d.deleted ? d : null; }
  allDocs() { return [...this.map.values()]; }

  add(m = {}) {
    const t = this.now();
    const doc = { id: this._id(), text: '', color: MEMO_COLORS[0], ...cleanMemo(m), done: false, doneAt: null, createdAt: t, updatedAt: t, deleted: false };
    this.map.set(doc.id, doc);
    this._wrote([doc]);
    return doc.id;
  }
  /** 글·색 고치기 (넘긴 것만 바뀜) */
  update(id, patch) { return this._put(id, cleanMemo(patch || {})); }
  /** 마무리(done=true) / 되살리기(done=false) */
  setDone(id, done = true) { return this._put(id, { done: !!done, doneAt: done ? this.now() : null }); }
  /** 완전히 지우기 (묘비로 남겨 다른 기기에도 전달) */
  remove(ids) {
    const docs = [];
    for (const id of [].concat(ids)) {
      const old = this.map.get(id);
      if (!old || old.deleted) continue;
      const doc = { ...old, deleted: true, updatedAt: this._stamp(old) };
      this.map.set(id, doc);
      docs.push(doc);
    }
    if (docs.length) this._wrote(docs);
    return docs.length;
  }

  // ---- SyncEngine이 쓰는 부분 (LocalDocStore와 같은 모양) ----
  applyRemote(docs, { full = false } = {}) {
    const { changed, toPush } = mergeRemote(this.map, docs, { full });
    for (const d of toPush) this.dirty[d.id] = d.updatedAt;
    for (const id of Object.keys(this.dirty)) {
      const d = this.map.get(id);
      if (!d || d.updatedAt > this.dirty[id]) delete this.dirty[id];
    }
    if (changed || toPush.length) this._save(changed);
    return toPush;
  }
  getDirtyDocs() { return Object.keys(this.dirty).map((id) => this.map.get(id)).filter(Boolean); }
  markClean(pairs) {
    let any = false;
    for (const { id, updatedAt } of pairs) if (this.dirty[id] !== undefined && this.dirty[id] <= updatedAt) { delete this.dirty[id]; any = true; }
    if (any) this._save(false);
  }
  /** 일정 저장소(LocalDocStore.claimOwner)와 같은 규칙: 같은 서버의 다른 계정이면 비우고 true, 서버(프로젝트)를 옮긴 경우는 그대로 둔다 */
  claimOwner(uid, project = null) {
    const moved = !!this.owner && !!project && this.project !== project;
    if (this.owner === uid && !moved && (!project || this.project === project)) return false;
    const hadOther = !!this.owner && this.owner !== uid && !moved;
    this.owner = uid;
    if (project) this.project = project;
    if (hadOther) { this.map.clear(); this.dirty = {}; }
    this._save(hadOther);
    return hadOther;
  }
}

/** Firestore users/{uid}/memos 실시간 구독. fs = 'firebase/firestore' 모듈 (sync-core.js의 listen과 같은 방식) */
function listenMemos(fs, db, uid, { onSnapshot, onError }) {
  const col = fs.collection(db, 'users', uid, 'memos');
  let first = true;
  let lastFromCache = null;
  return fs.onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
    const fromCache = !!snap.metadata.fromCache;
    if (!first && snap.docChanges().length === 0 && fromCache === lastFromCache) return;
    first = false; lastFromCache = fromCache;
    const docs = [];
    snap.forEach((d) => { const x = fromRemoteMemo(d.id, d.data()); if (x) docs.push(x); });
    onSnapshot(docs, { fromCache });
  }, (err) => onError(err));
}

async function pushMemos(fs, db, uid, docs) {
  for (let i = 0; i < docs.length; i += 400) {
    const b = fs.writeBatch(db);
    for (const d of docs.slice(i, i + 400)) b.set(fs.doc(db, 'users', uid, 'memos', d.id), toRemoteMemo(d));
    await b.commit();
  }
}

/** 포스트잇 첫 줄(목록·알림에 보일 짧은 제목) */
function memoTitle(m, max = 40) {
  const line = String((m && m.text) || '').split('\n').map((s) => s.trim()).find(Boolean) || '(빈 메모)';
  return line.length > max ? line.slice(0, max - 1) + '…' : line;
}

module.exports = { MEMO_COLORS, MAX_TEXT, cleanMemo, toRemoteMemo, fromRemoteMemo, MemoStore, listenMemos, pushMemos, memoTitle };
