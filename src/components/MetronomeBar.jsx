import { Chip } from './controls/ControlPrimitives.jsx';

export const BARS_PER_CHORD = [[0, '다 치면'], [1, '1마디'], [2, '2마디'], [4, '4마디']];

// 지판 아래 메트로놈 막대: 시작/정지, 템포, 박 표시, 코드 넘김(다 치면 / N마디마다)
export default function MetronomeBar({ metronome, bpm, setBpm, barsPerChord, setBarsPerChord, chordBar }) {
  const change = (delta) => setBpm((value) => Math.min(220, Math.max(40, value + delta)));
  const status = !metronome.running ? '' : metronome.bar < 0 ? `카운트 ${metronome.beat + 1}` : barsPerChord ? `${Math.min(chordBar + 1, barsPerChord)}/${barsPerChord}마디` : '';
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="button" onClick={metronome.toggle} aria-pressed={metronome.running} className={`btn ${metronome.running ? 'btn-dark' : 'btn-primary'} min-w-28`}>{metronome.running ? '■ 정지' : '▶ 메트로놈'}</button>
      <div className="flex items-center gap-1" role="group" aria-label="템포">
        <button type="button" className="btn btn-outline size-9 p-0" aria-label="템포 5 내리기" onClick={() => change(-5)}>−</button>
        <span className="w-20 text-center text-sm font-bold tabular-nums text-ink">{bpm} BPM</span>
        <button type="button" className="btn btn-outline size-9 p-0" aria-label="템포 5 올리기" onClick={() => change(5)}>+</button>
      </div>
      <div className="flex items-center gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((beat) => <span key={beat} className={`size-3 rounded-full transition-colors duration-75 ${metronome.running && metronome.beat === beat ? (beat === 0 ? 'bg-brand' : 'bg-accent/70') : 'bg-ceramic'}`} />)}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="코드 넘김">
        <span className="text-xs font-semibold text-ink-soft">코드 넘김</span>
        {BARS_PER_CHORD.map(([value, label]) => <Chip key={value} active={barsPerChord === value} onClick={() => setBarsPerChord(value)}>{label}</Chip>)}
      </div>
      {status && <span className="text-sm font-bold tabular-nums text-brand">{status}</span>}
    </div>
  );
}
