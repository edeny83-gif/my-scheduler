// 일정 저장소: 이 PC의 JSON 파일이 원본. 클라우드 동기화(sync-main.js)가 이 파일과 서버를 맞춘다.
// 로직은 PC·폰 공통(sync-core.js·memo-core.js)이고, 여기서는 파일 저장만 맡는다.
const fs = require('node:fs');
const path = require('node:path');
const { LocalDocStore, clean } = require('./sync-core');
const { MemoStore } = require('./memo-core');

/** 파일을 읽어 data로 넘기고, 바뀔 때마다 직전 상태를 .bak로 남긴 뒤 안전하게(임시 파일 → 이름 바꾸기) 저장한다 */
function fileBacked(dir, name) {
  const file = path.join(dir, name);
  let data = null;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* 처음 실행 */ }
  const persist = (json) => {
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); // 직전 상태 백업
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(json, null, 2));
    fs.renameSync(tmp, file);
  };
  return { file, data, persist };
}

class LocalStore extends LocalDocStore {
  constructor(dir) {
    const { file, data, persist } = fileBacked(dir, 'events.json');
    super({ data, persist });
    this.file = file;
  }
}

/** 포스트잇 메모 저장소 (memos.json) */
class LocalMemoStore extends MemoStore {
  constructor(dir) {
    const { file, data, persist } = fileBacked(dir, 'memos.json');
    super({ data, persist });
    this.file = file;
  }
}

module.exports = { LocalStore, LocalMemoStore, clean };
