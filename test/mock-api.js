// 브라우저 미리보기용 가짜 api (Electron 없이 화면 확인)
(() => {
  const today = new Date(); today.setHours(0,0,0,0);
  const d = (n, h = 0, m = 0) => { const x = new Date(today); x.setDate(x.getDate() + n); x.setHours(h, m); return x.getTime(); };
  const settings = {
    fontFamily: 'Noto Sans CJK KR', titleSize: 34, dateSize: 13, eventSize: 12,
    colors: { title: '#ffffff', weekday: '#d5dde8', date: '#f4f7fb', sunday: '#ff8f8f', saturday: '#90b8ff', event: '#a8e0ff', list: '#f4f7fb' },
    bgColor: '#16202c', bgOpacity: 0.35, todayColor: '#ffffff', todayOpacity: 0.16, border: true, showList: true, showQuick: true, maxLanes: 3,
    locked: false, docked: false, holidays: { enabled: true, observances: false }, google: { enabled: true, color: '#ffd28a' }, calendars: [],
  };
  let events = [
    { id: '1', title: '학년 협의회', start: d(0, 15), end: d(0, 16), allDay: false, color: '', remind: [10], location: '3층 회의실', memo: '' },
    { id: '2', title: '수학여행', start: d(2), end: d(5), allDay: true, color: '#ffd28a', remind: [] },
    { id: '3', title: '교육청 연수 (원주)', start: d(-3), end: d(-1), allDay: true, color: '#a8f0b8', remind: [] },
    { id: '4', title: '학부모 상담 주간', start: d(7), end: d(11), allDay: true, color: '#d4b8ff', remind: [] },
    { id: '5', title: '독서 행사 준비', start: d(1, 9, 30), end: d(1, 10, 30), allDay: false, color: '', remind: [] },
    { id: '6', title: '과학실 점검', start: d(1, 13), end: d(1, 14), allDay: false, color: '#ff9e9e', remind: [] },
    { id: '7', title: '방과후 회의', start: d(1, 16), end: d(1, 17), allDay: false, color: '', remind: [] },
    { id: '8', title: '생활기록부 마감', start: d(1, 17), end: d(1, 18), allDay: false, color: '#ffb877', remind: [] },
    { id: '9', title: '체육대회', start: d(9), end: d(9), allDay: true, color: '', remind: [] },
    { id: 'b1', title: `📋 브리핑 ${today.getMonth() + 1}/${today.getDate()}`, start: d(0), end: d(0), allDay: true, color: '#d4b8ff', remind: [], source: 'claude-code',
      memo: `# 📋 이음톡 브리핑\n쪽지 받음 12통 · 보냄 4통 · 일정 추가 3건\n\n## ⏰ 오늘·내일 처리할 일\n- [미처리] 출석부 제출 — 마감 내일(금) 17:00\n- [처리함] **학년 협의회 자료** — 보낸 쪽지로 회신함(어제 오후 2:12)\n\n## 📅 마이스케쥴에 넣은 일정\n- 11/12(목) 14:00 학년 협의회 (3층 회의실)\n\n## ⚠️ 직접 확인이 필요한 것\n- 날짜가 불분명한 쪽지 1통(받은 시각 어제 10:15)` },
  ];
  const external = [
    { id: 'g1', title: '치과 예약', start: d(3, 11), end: d(3, 12), allDay: false, readOnly: true, calendar: '구글 캘린더', color: '#ffd28a' },
  ];
  const ymd = (ms) => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; };
  const holidays = [{ date: ymd(d(4)), name: '개천절', holiday: true }, { date: ymd(d(13)), name: '한글날', holiday: true }];
  const listeners = {};
  // 바탕화면에 붙이기(dock.js)의 가짜: 설치 → 붙임, 더블클릭 → 입력, ⚙ → 붙임 풀기
  let dockState = { docked: false, active: false };
  const setDock = (s, extra = {}) => { dockState = s; settings.docked = s.docked; listeners['dock-state']?.({ ...s, ...extra }); };
  window.__mock = { settings, listeners, calls: [], get dock() { return dockState; } };
  window.api = {
    getState: async () => ({ settings, events, external, holidays, feedStatus: { holidays: { ok: true, at: Date.now() } }, pinAvailable: true, dock: dockState }),
    gear: async () => { window.__mock.calls.push('gear'); setDock({ docked: false, active: false }); },
    dockInstall: async () => { setDock({ docked: true, active: false }, { snap: true }); return dockState; },
    dockEdit: async () => { setDock({ docked: false, active: false }); return dockState; },
    dockActivate: async () => { if (dockState.docked) setDock({ docked: true, active: true }); return dockState; },
    dockDeactivate: async () => { if (dockState.docked) setDock({ docked: true, active: false }); return dockState; },
    dockPing: (busy) => { window.__mock.calls.push(['ping', busy]); },
    dockRearm: () => { window.__mock.calls.push('rearm'); },
    addEvent: async (e) => { events.push({ ...e, id: String(Math.random()) }); listeners.events?.(events); },
    updateEvent: async (id, e) => { events = events.map((x) => x.id === id ? { ...x, ...e } : x); listeners.events?.(events); },
    deleteEvent: async (id) => { events = events.filter((x) => x.id !== id); listeners.events?.(events); },
    getFonts: async () => ['Malgun Gothic', 'Noto Sans CJK KR', 'Nanum Gothic'],
    updateSettings: async (p) => { Object.assign(settings, p); listeners.settings?.(settings); return settings; },
    resetSettings: async () => settings, openSettings: async () => {}, refreshFeeds: async () => {}, windowAction: async () => {},
    resizeStart() {}, resizeMove() {}, resizeEnd() {},
    syncStatus: async () => ({ phase: 'online', email: 'teacher@example.com' }),
    // 빠른 입력: "상담"이 들어가면 내일 15시 일정 하나를 넣는 가짜 AI
    aiCommand: async ({ text }) => {
      await new Promise((r) => setTimeout(r, 300));
      if (/지워|삭제/.test(text)) { // 가짜 지우기: "체육대회" 지움
        const removed = events.filter((e) => e.title === '체육대회');
        events = events.filter((e) => !removed.includes(e));
        listeners.events?.(events);
        return { kind: 'prompt', summary: text, added: [], removed, skipped: [], undated: [] };
      }
      const date = ymd(d(1));
      const item = { title: '학부모 상담', kind: '일정', date, time: '15:00' };
      const dup = events.some((e) => e.title === item.title && ymd(e.start) === date);
      if (dup) return { kind: 'prompt', summary: '', added: [], skipped: [{ item, reason: '이미 있음' }], undated: [] };
      const id = String(Math.random());
      events.push({ id, title: item.title, start: d(1, 15), end: d(1, 16), allDay: false, color: '#ffd28a', remind: [30], source: 'ai' });
      listeners.events?.(events);
      return { kind: 'prompt', summary: text, added: [{ id, item }], skipped: [], undated: [{ title: '체육대회 준비' }] };
    },
    restoreItems: async (list) => { events.push(...list.map((e) => ({ ...e, id: String(Math.random()) }))); listeners.events?.(events); },
    undoItems: async (ids) => { events = events.filter((x) => !ids.includes(x.id)); listeners.events?.(events); },
    // 포스트잇 메모(note.html·memos.html 미리보기): ?id=m1 이면 그 메모
    ...(() => {
      const COLORS = ['#fff3a3', '#ffd0dc', '#c9f2d0', '#cfe6ff', '#ffe0b8'];
      let memos = [
        { id: 'm1', text: '3교시 끝나고 교무실에 출석부 내기!\n학부모 상담 전화 2건 회신', color: COLORS[0], done: false, doneAt: 0, createdAt: d(0, 8), updatedAt: d(0, 8) },
        { id: 'm2', text: '체육대회 물품 신청 (금요일까지)', color: COLORS[1], done: false, doneAt: 0, createdAt: d(0, 9), updatedAt: d(0, 9) },
        { id: 'm3', text: '현장체험학습 동의서 걷기', color: COLORS[2], done: true, doneAt: d(-1, 15), createdAt: d(-2, 9), updatedAt: d(-1, 15) },
      ];
      const state = () => ({ active: memos.filter((m) => !m.done), done: memos.filter((m) => m.done) });
      const changed = () => { listeners.memos?.(state()); for (const m of memos) listeners.memo?.(m); };
      window.__mock.memos = () => memos;
      return {
        memoList: async () => state(),
        memoGet: async (id) => ({ memo: memos.find((m) => m.id === id) || null, colors: COLORS }),
        memoNew: async () => { const id = 'm' + Date.now(); memos.push({ id, text: '', color: COLORS[0], done: false, doneAt: 0, createdAt: Date.now(), updatedAt: Date.now() }); window.__mock.calls.push('memoNew'); changed(); return id; },
        memoUpdate: async (id, p) => { memos = memos.map((m) => m.id === id ? { ...m, ...p, updatedAt: Date.now() } : m); changed(); },
        memoDone: async (id, done) => { memos = memos.map((m) => m.id === id ? { ...m, done, doneAt: done ? Date.now() : 0 } : m); changed(); },
        memoRemove: async (id) => { memos = memos.filter((m) => m.id !== id); changed(); },
        memoShow: async () => {}, memoShowAll: async () => {},
        memoClearDone: async () => { memos = memos.filter((m) => !m.done); changed(); },
        openMemos: async () => {},
      };
    })(),
    on: (ch, cb) => { listeners[ch] = cb; },
  };
})();
