import { alternateDirection, CHART_KEYS, getTwoFiveOne, POSITION_SHIFTS, PROGRESSION_LABELS, SWEEP_DIRECTIONS } from '../../utils/twoFiveOne.js';
import { CHORD_ROMANS } from '../../features/twoFiveOne/useTwoFiveOnePractice.js';
import ChipGroup from './ChipGroup.jsx';
import { Field, Section, Segmented, Select, Switch } from './ControlPrimitives.jsx';

export default function TwoFiveOneControls({ state }) {
  return (
    <div className="control-stack">
      <Section title="연습 방법">
        {!state.sevenOne && !state.alternate && <Field label="연습 방식"><Segmented ariaLabel="ii-V-I 연습 방식" value={state.practice} onChange={state.setPractice} options={[{ value: 'SWEEP', label: '포지션 훑기' }, { value: 'STRING', label: '한 줄 1·3·5·7' }]} /></Field>}
        {state.sweep ? (
          <>
            {state.alternate ? <>
              <Field label="첫 방향"><Segmented ariaLabel="첫 코드 방향" value={state.firstDirection} onChange={state.setFirstDirection} options={[{ value: 'UP', label: '상행 6→1 시작' }, { value: 'DOWN', label: '하행 1→6 시작' }]} /></Field>
              <Field label="시작 지점"><StartChart state={state} /></Field>
            </> : <Field label="방향"><Segmented ariaLabel="훑는 방향" value={state.direction} onChange={state.setDirection} options={Object.entries(SWEEP_DIRECTIONS).map(([value, label]) => ({ value, label }))} /></Field>}
            <Field label="시작 위치">
              <Select label="시작 프렛" value={state.rangeStart} onChange={(value) => state.moveStart(Number(value))}>{Array.from({ length: 23 }, (_, fret) => <option key={fret} value={fret}>6번줄 {fret}프렛 근처 루트</option>)}</Select>
              <p className="w-full text-xs leading-relaxed text-ink-soft">{state.sevenOne ? '6번줄은 루트만, 그 뒤 줄마다 (3·5) (7·1)을 이어 가요. 왕복이면 6번줄에서 루트 다음 7까지 쳐요.' : '줄마다 두 음씩 1→3→5→7을 이어 가요.'}</p>
            </Field>
            <Field label="포지션 이동">
              <Segmented ariaLabel="포지션 자동 이동" value={state.shift} onChange={state.setShift} options={Object.entries(POSITION_SHIFTS).map(([value, label]) => ({ value, label }))} />
              {state.shift !== 'OFF' && <Select label="이동 칸 수" value={state.shiftBy} onChange={(value) => state.setShiftBy(Number(value))}>{[1, 2, 3, 4, 5].map((step) => <option key={step} value={step}>{step}칸씩</option>)}</Select>}
            </Field>
          </>
        ) : (
          <Field label="줄"><Select label="ii-V-I 줄" value={state.string} onChange={(value) => state.setString(value === 'SEQ' ? 'SEQ' : Number(value))}><option value={0}>전체 줄</option><option value="SEQ">6→1→6 순차 (코드마다 다음 줄)</option>{[6, 5, 4, 3, 2, 1].map((string) => <option key={string} value={string}>{string}번줄</option>)}</Select></Field>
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
