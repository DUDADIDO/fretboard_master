import { alternateDirection, CHART_KEYS, getTwoFiveOne, POSITION_SHIFTS, PROGRESSION_LABELS } from '../../utils/twoFiveOne.js';
import { CHORD_ROMANS } from '../../features/twoFiveOne/useTwoFiveOnePractice.js';
import { MAX_FRET } from '../../utils/fretboard.js';
import ChipGroup from './ChipGroup.jsx';
import { Chip, Field, Section, Segmented, Select, Switch } from './ControlPrimitives.jsx';

export default function TwoFiveOneControls({ state, pattern = null }) {
  return (
    <div className="control-stack">
      <Section title="연습 방법">
        {pattern}
        {state.sweep ? (
          <>
            {state.alternate ? <>
              <Field label="첫 방향"><Segmented ariaLabel="첫 코드 방향" value={state.firstDirection} onChange={state.setFirstDirection} options={[{ value: 'UP', label: '상행 6→1 시작' }, { value: 'DOWN', label: '하행 1→6 시작' }]} /></Field>
              <Field label="시작 지점">
                <details className="settings-details w-full"><summary>{state.chord.symbol} ({state.keyLabel(state.key)})부터 · {state.chordDirection === 'UP' ? '6→1' : '1→6'} · 눌러서 바꾸기</summary><div className="mt-2"><StartChart state={state} /></div></details>
              </Field>
            </> : null}
            <Field label="시작 위치">
              <Select label="시작 프렛" value={state.rangeStart} onChange={(value) => state.moveStart(Number(value))}>{Array.from({ length: MAX_FRET - 1 }, (_, fret) => <option key={fret} value={fret}>6번줄 {fret}프렛 근처 루트</option>)}</Select>
            </Field>
            <Field label="포지션 이동">
              <Segmented ariaLabel="포지션 자동 이동" value={state.shift} onChange={state.setShift} options={Object.entries(POSITION_SHIFTS).map(([value, label]) => ({ value, label }))} />
              {state.shift !== 'OFF' && <Select label="이동 칸 수" value={state.shiftBy} onChange={(value) => state.setShiftBy(Number(value))}>{[1, 2, 3, 4, 5].map((step) => <option key={step} value={step}>{step}칸씩</option>)}</Select>}
            </Field>
          </>
        ) : (
          <><Field label="줄"><Select label="ii-V-I 줄" value={state.string} onChange={(value) => state.setString(value === 'SEQ' ? 'SEQ' : Number(value))}><option value={0}>전체 줄</option><option value="SEQ">6→1→6 순차 (코드마다 다음 줄)</option>{[6, 5, 4, 3, 2, 1].map((string) => <option key={string} value={string}>{string}번줄</option>)}</Select></Field>
          {state.string === 'SEQ' && <Field label="이전 줄"><Chip active={state.keepPrevious} onClick={() => state.setKeepPrevious((value) => !value)}>이전 줄 유지 {state.keepPrevious ? 'ON' : 'OFF'}</Chip></Field>}</>
        )}
        <Field label="코드톤"><Segmented ariaLabel="찾을 코드톤" value={state.toneSet} onChange={state.setToneSet} options={[{ value: 'ALL', label: '1 3 5 7 전체' }, { value: 'GUIDE', label: '루트 + 가이드톤 3·7' }]} /></Field>
      </Section>

      <Section title="출제 범위">
        <Field label="진행"><Segmented ariaLabel="진행 종류" value={state.progressionMode} onChange={state.setProgressionMode} options={Object.entries(PROGRESSION_LABELS).map(([value, label]) => ({ value, label }))} /></Field>
        <Field label="출제 코드">
          <ChipGroup label="출제 코드" bulk={false} value={state.chordFilter} onChange={state.setChordFilter}
            options={CHORD_ROMANS.map((roman) => {
              const chord = state.progression.find((item) => item.roman === roman);
              return { value: roman, label: `${chord.label} · ${chord.symbol}` };
            })} />
        </Field>
        <Field label="키 순서"><Segmented ariaLabel="키 진행 순서" value={state.keyOrder} onChange={state.setKeyOrder} options={[{ value: 'CHART', label: '차트 순서 (4도)' }, { value: 'FIXED', label: '한 키 반복' }, { value: 'RANDOM', label: '랜덤' }]} /></Field>
        {state.keyOrder !== 'RANDOM' && !state.alternate && <Field label={state.keyOrder === 'FIXED' ? '키' : '시작 키'}><Select label="ii-V-I 키" value={state.key} onChange={state.setKey}>{CHART_KEYS.filter((key) => !state.usesPool || state.keyPool.includes(key)).map((key) => <option key={key} value={key}>{state.keyLabel(key)}</option>)}</Select></Field>}
        {state.usesPool && <Field label="출제 키"><ChipGroup label="출제 키" value={state.keyPool} onChange={state.setKeyPool} options={CHART_KEYS.map((key) => ({ value: key, label: key }))} /></Field>}
      </Section>

      <Section title="키별 기록">
        <KeyStats state={state} />
      </Section>

      <Section title="도움">
        <Switch label="음이름 힌트" description="문제 설명에 찾을 음 이름(예: D)을 같이 보여줘요" checked={state.showNames} onChange={state.setShowNames} />
        <details className="settings-details"><summary>{state.keyLabel(state.key)} 코드톤 표</summary>
          <table className="mt-2 w-full text-left text-xs">
            <thead className="text-ink-soft"><tr><th className="py-1">코드</th><th>근음</th><th>3음</th><th>5음</th><th>7음</th></tr></thead>
            <tbody>{state.progression.map((chord) => <tr key={chord.roman} className={chord.roman === state.chord.roman ? 'font-semibold text-brand' : 'text-ink'}><td className="py-1 font-bold">{chord.label} {chord.symbol}</td>{chord.tones.map((tone) => <td key={tone.degree}>{tone.name} <span className="text-ink-soft">({tone.degree})</span></td>)}</tr>)}</tbody>
          </table>
        </details>
        {!state.sweep && <details className="settings-details"><summary>패턴 힌트</summary><p className="mt-2 text-ink">{state.hint}</p></details>}
      </Section>
    </div>
  );
}

// 번갈아 모드의 시작 지점: 차트 모양 그대로 칸을 눌러 그 코드부터 시작한다.
// 지금 칸에서부터 앞으로 칠 코드마다 방향(6→1 / 1→6)을 미리 보여준다.
function StartChart({ state }) {
  const playable = (key, roman) => state.chordFilter.includes(roman) && (!state.usesPool || state.keyPool.includes(key));
  // 지금 칸부터 차트 순서로 한 바퀴 돌며 방향을 매긴다(차트 순서일 때만. 한 키 반복이면 지금 키만).
  const plan = new Map();
  const keys = state.keyOrder === 'CHART' ? CHART_KEYS.map((_, index) => CHART_KEYS[(CHART_KEYS.indexOf(state.key) + index) % CHART_KEYS.length]) : [state.key];
  let turn = state.turn;
  if (state.keyOrder !== 'RANDOM') {
    keys.forEach((key, keyIndex) => getTwoFiveOne(key, state.progressionMode).forEach((chord) => {
      if (!playable(key, chord.roman)) return;
      const activeIndex = state.activeChords.findIndex((item) => item.roman === chord.roman);
      if (keyIndex === 0 && activeIndex < state.chordIndex) return;
      plan.set(`${key}-${chord.roman}`, alternateDirection(turn, state.firstDirection)); turn += 1;
    }));
  } else plan.set(`${state.key}-${state.chord.roman}`, state.chordDirection);
  return (
    <div className="w-full">
      <p className="mb-2 text-xs leading-relaxed text-ink-soft">시작할 코드를 누르세요. 그 코드부터 첫 방향으로 시작해서 번갈아 가요.</p>
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="시작 지점">
        {CHART_KEYS.flatMap((key) => getTwoFiveOne(key, state.progressionMode).map((chord) => {
          const id = `${key}-${chord.roman}`;
          const now = key === state.key && chord.roman === state.chord.roman;
          const direction = plan.get(id);
          const enabled = playable(key, chord.roman);
          return (
            <button key={id} type="button" disabled={!enabled} aria-pressed={now}
              onClick={() => state.startAt(key, state.activeChords.findIndex((item) => item.roman === chord.roman))}
              className={`flex items-baseline justify-between gap-1 rounded-md border px-2 py-1.5 text-left text-sm transition ${now ? 'border-brand bg-brand text-white' : enabled ? 'border-line bg-surface text-ink hover:border-brand' : 'border-transparent text-ink-soft/40'}`}>
              <span className="font-semibold">{chord.symbol}</span>
              {direction && <span className={`text-[11px] tabular-nums ${now ? 'text-white/85' : direction === 'UP' ? 'text-brand' : 'text-ink-soft'}`}>{direction === 'UP' ? '6→1' : '1→6'}</span>}
            </button>
          );
        }))}
      </div>
    </div>
  );
}

// 키·코드별 평균 시간과 실수. 약한 키(점수 높은 순)를 표시하고 그 키만 골라 연습할 수 있다.
function KeyStats({ state }) {
  const weak = state.weakKeys.slice(0, 4);
  const cell = (key, roman) => {
    const row = state.stats[`${state.progressionMode}-${key}-${roman}`];
    if (!row) return <td key={roman} className="py-1 text-ink-soft/50">-</td>;
    const done = row.runs - row.fails;
    return <td key={roman} className="py-1 tabular-nums">{done ? (row.ms / done / 1000).toFixed(1) : '-'}초{row.misses ? <span className="text-danger"> ·{row.misses}</span> : null}</td>;
  };
  if (!state.weakKeys.length) return <p className="text-xs leading-relaxed text-ink-soft">코드를 치면 키·코드마다 걸린 시간과 실수가 쌓여요. 어느 키가 약한지 여기서 볼 수 있어요.</p>;
  return (
    <>
      <p className="text-xs leading-relaxed text-ink-soft">코드 하나에 걸린 평균 시간 · <span className="text-danger">실수 횟수</span>. 약한 키: <b className="text-ink">{weak.join(', ')}</b></p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => state.practiceWeak(4)}>약한 키 {weak.length}개만 연습</button>
        <button type="button" className="btn btn-outline" onClick={() => { if (window.confirm('키별 기록을 모두 지울까요?')) state.clearStats(); }}>기록 지우기</button>
      </div>
      <details className="settings-details w-full"><summary>키별 기록 표</summary>
        <table className="mt-2 w-full table-fixed text-left text-xs">
          <thead className="text-ink-soft"><tr><th className="w-12 py-1">키</th>{state.progression.map((chord) => <th key={chord.roman}>{chord.label}</th>)}</tr></thead>
          <tbody>{CHART_KEYS.map((key) => <tr key={key} className={weak.includes(key) ? 'font-semibold text-danger' : 'text-ink'}><td className="py-1 font-bold">{key}</td>{['ii', 'V', 'I'].map((roman) => cell(key, roman))}</tr>)}</tbody>
        </table>
      </details>
    </>
  );
}
