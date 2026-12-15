import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App.jsx';
import './styles.css';
import { connectFromHash, startAutoFlush } from './utils/practiceLog.js';

// 연습 일지에서 "Fretmaster와 연결"로 열었으면 연결 정보를 저장한다.
if (connectFromHash()) window.setTimeout(() => window.alert('연습 일지와 연결됐어요. 이제 이 브라우저에서 연습한 시간과 정답률이 일지에 들어가요.'), 300);
startAutoFlush();

// 새 버전을 배포하면 열려 있던 화면도 알아서 새 버전으로 다시 불러온다.
// 앱을 다시 볼 때와 30분마다 서버에 새 버전이 있는지 확인한다.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => { if (navigator.onLine) registration.update().catch(() => {}); };
    window.setInterval(check, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>,
);
