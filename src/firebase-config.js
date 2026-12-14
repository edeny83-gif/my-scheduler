// Firebase 웹 앱 설정값. 프로젝트를 구분하는 공개 값이라 코드에 들어 있어도 안전하다.
// 실제 보안은 Firestore 보안 규칙(firestore.rules: 로그인한 본인만 자기 데이터 접근)이 담당한다.
export const firebaseConfig = {
  apiKey: 'AIzaSyAH3q8_8O_hqD6FvhDAqPchnY8SJ3TQU7A',
  authDomain: 'my-scheduler-526f0.firebaseapp.com',
  projectId: 'my-scheduler-526f0',
  storageBucket: 'my-scheduler-526f0.firebasestorage.app',
  messagingSenderId: '14740858548',
  appId: '1:14740858548:web:1beb48e8107580306959e1',
};
