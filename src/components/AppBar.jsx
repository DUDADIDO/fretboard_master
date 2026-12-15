import { useNavigate } from 'react-router-dom';
import { NAV_MODES } from '../constants/modes.js';
import Dropdown from './controls/Dropdown.jsx';
import MicButton from './MicButton.jsx';

export default function AppBar({ navMode, mobile = false, mic = null, realPractice = null, onRealPractice, keepPrevious = null, onKeepPrevious, onHelp, onSettings }) {
  const navigate = useNavigate();
  const change = (id) => navigate(`/practice/${id === 'notes' ? 'all' : id}`);
  return (
    <nav aria-label="연습 모드" className="card flex shrink-0 items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4">
      {!mobile && <span className="mr-1 text-xl font-extrabold tracking-[-0.03em] text-brand">Fretmaster</span>}
      <Dropdown label="연습 모드" size="lg" value={navMode.id} onChange={change} className="flex-1 sm:max-w-64 sm:flex-none sm:w-64">
        {NAV_MODES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </Dropdown>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {mic?.error && <span className="hidden max-w-72 text-xs leading-snug text-danger md:block">{mic.error}</span>}
        {mic && <MicButton mic={mic} mobile={mobile} />}
        {realPractice != null && <button type="button" aria-pressed={realPractice} onClick={onRealPractice} title="진짜 기타처럼 지판과 정답 여부만 보여줘요" className={`btn ${realPractice ? 'btn-primary' : 'btn-outline'}`}>실전</button>}
        {keepPrevious != null && <button type="button" aria-pressed={keepPrevious} onClick={onKeepPrevious} title="앞서 끝낸 줄에서 찾은 음을 지판에 계속 남겨요" className={`btn ${keepPrevious ? 'btn-primary' : 'btn-outline'}`}>{mobile ? '이전 줄' : `이전 줄 ${keepPrevious ? 'ON' : 'OFF'}`}</button>}
        <button type="button" onClick={onHelp} className="btn btn-outline">{mobile ? '?' : '사용법'}</button>
        <button type="button" onClick={onSettings} className="btn btn-primary">설정</button>
      </div>
    </nav>
  );
}
