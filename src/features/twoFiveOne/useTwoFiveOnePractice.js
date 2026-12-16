import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStoredState } from '../../hooks/useStoredState.js';
import { MAX_FRET } from '../../utils/fretboard.js';
import { getChordToneHint } from '../../utils/chords.js';
import { isSamePitchClass } from '../../utils/notes.js';
import { alternateDirection, CHART_KEYS, DIRECTION_LABELS, getHandPath, getTwoFiveOne, GUIDE_DEGREES, keyLabel, nextPositionOffset, SEVEN_ONE_PER_STRING, SEVEN_ONE_TAIL_BELOW } from '../../utils/twoFiveOne.js';

const ALL_STRINGS = [1, 2, 3, 4, 5, 6];
// 한 줄 연습의 '6→1→6 순차': 코드 하나를 끝낼 때마다 다음 줄로 (지판 음 찾기의 6→1→6 순차와 같은 순서)
export const STRING_SEQUENCE = [6, 5, 4, 3, 2, 1, 1, 2, 3, 4, 5, 6];
export const CHORD_ROMANS = ['ii', 'V', 'I'];

// initialPractice 'ALTERNATE': 포지션 훑기를 코드마다 6→1 / 1→6 번갈아 (Dm7 상행 → G7 하행 → CΔ7 상행 → Gm7 하행 …)
// initialPractice 'SEVEN_ONE': 6번줄은 루트만, 그 뒤 줄마다 (3·5) (7·1)로 b7·1을 같은 줄에서 잡는 별도 모드
export function useTwoFiveOnePractice(initialPractice = 'SWEEP') {
  const [practice, setPractice] = useStoredState(`fretmaster.251.${initialPractice}.practice`, initialPractice);
  // 포지션 = 한 손에 잡히는 프렛 범위. 자동 이동을 켜면 오프셋만큼 위로 옮겨 간다.
  const [rangeStart, setRangeStart] = useStoredState(`fretmaster.251.${initialPractice}.rangeStart`, 5);
  const [rangeEnd, setRangeEnd] = useStoredState(`fretmaster.251.${initialPractice}.rangeEnd`, 8);
  const [shift, setShift] = useStoredState(`fretmaster.251.${initialPractice}.shift`, 'OFF');
  const [shiftBy, setShiftBy] = useStoredState(`fretmaster.251.${initialPractice}.shiftBy`, 2);
  const [offset, setOffset] = useState(0);
  const [keysDone, setKeysDone] = useState(0);
  // ii-V-I 훑기는 한 번 올라가고 끝나는 연습이 아니라 항상 6→1→6 왕복이다(번갈아 모드는 코드마다 방향을 바꿔 이어 간다).
  const direction = 'UPDOWN';
  const [keyOrder, setKeyOrder] = useStoredState(`fretmaster.251.${initialPractice}.keyOrder`, 'CHART');
  const [progressionMode, setProgressionMode] = useStoredState(`fretmaster.251.${initialPractice}.progressionMode`, 'MAJOR'); // 메이저 ii-V-I / 마이너 iiø-V-i
  const [key, setKey] = useStoredState(`fretmaster.251.${initialPractice}.key`, 'C');
  const [string, setString] = useStoredState(`fretmaster.251.${initialPractice}.string`, 6); // 1~6, 0 = 전체 줄, 'SEQ' = 6→1→6 순차
  const [seqIndex, setSeqIndex] = useState(0);
  const [toneSet, setToneSet] = useStoredState(`fretmaster.251.${initialPractice}.toneSet`, 'ALL');
  const [showNames, setShowNames] = useStoredState(`fretmaster.251.${initialPractice}.showNames`, true);
  const [chordFilter, setChordFilter] = useStoredState(`fretmaster.251.${initialPractice}.chordFilter`, CHORD_ROMANS);
  const [keyPool, setKeyPool] = useStoredState(`fretmaster.251.${initialPractice}.keyPool`, CHART_KEYS);
  const [chordIndex, setChordIndex] = useState(0);
  const [firstDirection, setFirstDirection] = useStoredState(`fretmaster.251.${initialPractice}.firstDirection`, 'UP'); // 번갈아 모드: 상행 시작 / 하행 시작
  const pendingChord = useRef(null); // 시작 지점을 다른 키의 코드로 고르면 키가 바뀐 뒤 그 코드부터
  const [turn, setTurn] = useState(0); // 번갈아 모드에서 지금까지 끝낸 코드 수. 키가 바뀌어도 이어진다.
  const [step, setStep] = useState(0);
  const [rootFret, setRootFret] = useState(null);
  const [found, setFound] = useState([]);
  // 이전 줄 유지(한 줄 6→1→6 순차): 같은 키에서 앞서 끝낸 줄의 코드톤을 계속 보여 준다. [{ key, string, degree }]
  const [keepPrevious, setKeepPrevious] = useStoredState(`fretmaster.251.${initialPractice}.keepPrevious`, true);
  const [kept, setKept] = useState([]);
  const [wrongKey, setWrongKey] = useState(null);
  // 메트로놈으로 마디마다 코드를 넘길 때는 다 쳐도 바로 넘어가지 않고 마디가 바뀔 때 넘어간다.
  const [holdAdvance, setHoldAdvance] = useState(false);
  // 키·코드별 기록: 걸린 시간과 실수. 약한 키를 골라 다시 연습하는 데 쓴다.
  const [stats, setStats] = useStoredState(`fretmaster.251.${initialPractice}.stats`, {});
  const chordStart = useRef(0);
  const chordMisses = useRef(0);
  const keyRun = useRef({ ms: 0, misses: 0, chords: 0, fails: 0 });
  const [keySummary, setKeySummary] = useState(null); // 한 키를 끝낼 때마다 { key, ms, misses, chords, fails }

  const progression = useMemo(() => getTwoFiveOne(key, progressionMode), [key, progressionMode]);
  // 출제 코드로 고른 것만 ii → V → I 순서를 유지한 채 연습한다.
  const activeChords = useMemo(() => progression.filter((item) => chordFilter.includes(item.roman)), [chordFilter, progression]);
  const lastIndex = activeChords.length - 1;
  const chord = activeChords[Math.min(chordIndex, lastIndex)];
  // 가이드톤만 연습해도 기준이 되는 루트는 항상 포함한다.
  const chordTones = useMemo(() => toneSet === 'GUIDE' ? chord.tones.filter((tone) => tone.degree === '1' || GUIDE_DEGREES.includes(tone.degree)) : chord.tones, [chord, toneSet]);
  // 포지션 훑기: 6번줄 1–12프렛 루트(잘리면 한 옥타브 위)에서 출발해 줄마다 두 음씩 1→3→5→7→1… 이어 간다.
  // 줄을 넘어갈 때마다 손이 진행 방향으로 조금씩 옮겨 간다.
  const alternate = practice === 'ALTERNATE';
  // 같은 줄 묶음(번갈아 모드에서 고른다): '71' = 6번줄 루트만, 그 뒤 (3·5) (7·1) / '13' = 줄마다 (1·3) (5·7)
  const [pairing, setPairing] = useStoredState(`fretmaster.251.${initialPractice}.pairing`, '71');
  const sevenOne = practice === 'SEVEN_ONE' || (alternate && pairing === '71');
  const sweep = practice === 'SWEEP' || sevenOne || alternate;
  const chordDirection = alternate ? alternateDirection(turn, firstDirection) : direction;
  const position = rangeStart + offset;
  const lastFret = rangeEnd + offset;
  const width = lastFret - position + 1;
  const tones = useMemo(() => sweep ? getHandPath(chordTones, null, chordDirection, sevenOne ? SEVEN_ONE_PER_STRING : undefined, { tailBelow: sevenOne ? SEVEN_ONE_TAIL_BELOW : 0 }) : chordTones, [sevenOne, chordTones, chordDirection, position, sweep, width]);
  const stringSeq = !sweep && string === 'SEQ';
  const currentString = stringSeq ? STRING_SEQUENCE[seqIndex] : string;
  const activeStrings = sweep || currentString === 0 ? ALL_STRINGS : [currentString];

  const resetChord = useCallback(() => { setStep(0); setRootFret(null); setFound([]); setWrongKey(null); chordStart.current = performance.now(); chordMisses.current = 0; }, []);
  const restart = useCallback(() => { setChordIndex(pendingChord.current ?? 0); pendingChord.current = null; resetChord(); keyRun.current = { ms: 0, misses: 0, chords: 0, fails: 0 }; }, [resetChord]);
  useEffect(() => setKept([]), [key, progressionMode, string, toneSet, chordFilter, practice, keepPrevious]);
  useEffect(() => { if (seqIndex === 0) setKept([]); }, [seqIndex]);
  useEffect(restart, [key, progressionMode, string, toneSet, keyOrder, chordFilter, practice, pairing, position, width, direction, restart]);
  useEffect(() => { setSeqIndex(0); }, [string, practice]);
  useEffect(() => { setTurn(0); }, [practice, progressionMode, toneSet, keyOrder, chordFilter, rangeStart, rangeEnd, firstDirection]);
  useEffect(() => { resetChord(); }, [firstDirection, resetChord]);
  // 차트에서 고른 칸(키·코드)부터 시작한다. 그 코드가 첫 방향으로 시작된다.
  const startAt = useCallback((value, index) => {
    setTurn(0);
    if (value === key) { setChordIndex(index); resetChord(); return; }
    pendingChord.current = index;
    setKey(value);
  }, [key, resetChord]);
  useEffect(() => { setOffset(0); setKeysDone(0); }, [rangeStart, rangeEnd, shift, shiftBy, keyOrder, keyPool, practice]);
  // 시작 프렛을 바꾸면 폭은 유지한다.
  const moveStart = useCallback((value) => {
    setRangeStart(value);
    setRangeEnd((end) => Math.min(MAX_FRET, value + Math.max(1, end - rangeStart)));
  }, [rangeStart]);
  // 손 위치 막대를 끈 곳을 새 시작 위치로. 루트는 그 근처 루트로 맞춰진다.
  const setRange = useCallback((start) => { setOffset(0); setRangeStart(Math.min(MAX_FRET - 2, Math.max(0, start))); }, []);
  const setSpan = useCallback((span) => setRangeEnd(Math.min(MAX_FRET, rangeStart + span - 1)), [rangeStart]);
  // 출제 키에서 빠진 키에 머물러 있으면 차트 순서상 첫 출제 키로 옮긴다.
  const usesPool = keyOrder !== 'FIXED';
  useEffect(() => {
    if (usesPool && !keyPool.includes(key)) setKey(CHART_KEYS.find((item) => keyPool.includes(item)));
  }, [key, keyPool, usesPool]);

  const nextKey = useCallback(() => {
    const pool = CHART_KEYS.filter((item) => keyPool.includes(item));
    const done = keysDone + 1;
    setKeysDone(done);
    const cycleSize = keyOrder === 'FIXED' ? 1 : pool.length;
    if (sweep && (shift === 'KEY' || (shift === 'CYCLE' && done % cycleSize === 0))) setOffset((value) => nextPositionOffset(value, shiftBy, rangeEnd));
    if (keyOrder === 'FIXED' || pool.length === 1) { restart(); return; }
    if (keyOrder === 'CHART') setKey((value) => {
      const start = CHART_KEYS.indexOf(value);
      return CHART_KEYS.map((_, offset) => CHART_KEYS[(start + offset + 1) % CHART_KEYS.length]).find((item) => keyPool.includes(item));
    });
    else setKey((value) => {
      const others = pool.filter((item) => item !== value);
      return others[Math.floor(Math.random() * others.length)];
    });
  }, [keyOrder, keyPool, keysDone, rangeEnd, restart, shift, shiftBy, sweep]);

  // 최소 하나는 남겨 둔다.
  const toggleIn = (setter) => (value) => setter((current) => current.includes(value) ? (current.length === 1 ? current : current.filter((item) => item !== value)) : [...current, value]);
  const toggleChord = useCallback(toggleIn(setChordFilter), []); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleKey = useCallback(toggleIn(setKeyPool), []); // eslint-disable-line react-hooks/exhaustive-deps

  const advanceChord = useCallback(() => {
    if (stringSeq) setSeqIndex((index) => (index + 1) % STRING_SEQUENCE.length);
    if (alternate) setTurn((value) => value + 1);
    if (chordIndex < lastIndex) { setChordIndex(chordIndex + 1); resetChord(); }
    else {
      if (keyRun.current.chords) setKeySummary({ key, label: keyLabel(key, progressionMode), ...keyRun.current, at: Date.now() });
      keyRun.current = { ms: 0, misses: 0, chords: 0, fails: 0 };
      nextKey();
    }
  }, [alternate, chordIndex, key, lastIndex, nextKey, progressionMode, resetChord, stringSeq]);

  // 코드 하나의 결과를 남긴다. failed: 메트로놈 마디 안에 다 못 침
  const record = useCallback((failed) => {
    const id = `${progressionMode}-${key}-${chord.roman}`;
    const ms = failed ? 0 : performance.now() - chordStart.current;
    const misses = chordMisses.current + (failed ? 1 : 0);
    setStats((previous) => {
      const old = previous[id] ?? { runs: 0, ms: 0, misses: 0, fails: 0 };
      return { ...previous, [id]: { runs: old.runs + 1, ms: old.ms + ms, misses: old.misses + misses, fails: old.fails + (failed ? 1 : 0) } };
    });
    const run = keyRun.current;
    keyRun.current = { ms: run.ms + ms, misses: run.misses + misses, chords: run.chords + 1, fails: run.fails + (failed ? 1 : 0) };
  }, [chord.roman, key, progressionMode, setStats]);
  const noteMiss = useCallback(() => { chordMisses.current += 1; }, []);
  // 메트로놈 마디가 끝났을 때: 다 못 쳤으면 실패로 남기고 다음 코드로
  const advance = useCallback(() => {
    if (step < tones.length) record(true);
    advanceChord();
  }, [advanceChord, record, step, tones.length]);

  // 약한 키: 코드 평균 시간(초) + 실수율×4 점수가 높은 키부터
  const weakKeys = useMemo(() => {
    const scores = CHART_KEYS.map((item) => {
      const rows = ['ii', 'V', 'I'].map((roman) => stats[`${progressionMode}-${item}-${roman}`]).filter(Boolean);
      const runs = rows.reduce((sum, row) => sum + row.runs, 0);
      if (!runs) return null;
      const done = runs - rows.reduce((sum, row) => sum + row.fails, 0);
      const seconds = done ? rows.reduce((sum, row) => sum + row.ms, 0) / done / 1000 : 30;
      return { key: item, score: seconds + (rows.reduce((sum, row) => sum + row.misses, 0) / runs) * 4 };
    }).filter(Boolean);
    return scores.sort((a, b) => b.score - a.score).map((item) => item.key);
  }, [progressionMode, stats]);
  const practiceWeak = useCallback((count = 4) => { if (weakKeys.length) { setKeyPool(weakKeys.slice(0, count)); if (keyOrder === 'FIXED') setKeyOrder('CHART'); } }, [keyOrder, setKeyOrder, setKeyPool, weakKeys]);
  const clearStats = useCallback(() => setStats({}), [setStats]);

  const click = useCallback((node) => {
    if (!activeStrings.includes(node.string) || step >= tones.length) return;
    if (!sweep && found.some((item) => item.key === node.key)) return;
    const expected = tones[step];
    // 훑기는 순서가 핵심이라 같은 음이라도 다음 차례 위치가 아니면 틀린 것으로 본다.
    if (sweep ? node.key !== expected.key : !isSamePitchClass(node.note, expected.note)) {
      chordMisses.current += 1;
      setWrongKey(node.key); window.setTimeout(() => setWrongKey((value) => value === node.key ? null : value), 500); return;
    }
    if (expected.degree === '1') setRootFret(node.fret);
    const entry = { key: node.key, degree: expected.degree, anchor: expected.degree === '1' };
    // 왕복에서 내려오기 시작하면 올라갈 때 표시를 지우고 새로 칠한다. 기준인 루트는 남긴다.
    const turning = sweep && expected.pass === 1 && tones[step - 1]?.pass === 0;
    setFound((previous) => turning ? [...previous.filter((item) => item.anchor), entry] : [...previous, entry]);
    setStep(step + 1);
    if (step === tones.length - 1 && stringSeq && keepPrevious) setKept((previous) => [...previous.filter((item) => item.string !== currentString), ...[...found, entry].map((item) => ({ ...item, string: currentString }))]);
    if (step === tones.length - 1) { record(false); if (!holdAdvance) window.setTimeout(advanceChord, 850); }
  }, [activeStrings, advanceChord, currentString, found, holdAdvance, keepPrevious, record, step, stringSeq, sweep, tones]);

  const complete = step >= tones.length;
  const current = tones[Math.min(step, tones.length - 1)];
  const where = currentString === 0 ? '아무 줄에서' : `${currentString}번 줄에서${stringSeq ? ` (6→1→6 ${seqIndex + 1}/${STRING_SEQUENCE.length})` : ''}`;
  const name = showNames ? ` (${current.name})` : '';
  const ask = !sweep ? `${where} ${current.degree}${name}를 찾으세요`
    : step === 0 ? `${DIRECTION_LABELS[chordDirection]} · ${chordDirection === 'DOWN' ? `1번줄 ${current.degree}도${name}에서 시작` : (current.degree === '1' ? `6번줄 루트 1${name}에서 시작` : `6번줄 ${current.degree}도${name}에서 시작`)}`
      : `${DIRECTION_LABELS[chordDirection]} · 다음 ${current.degree}${name}`;
  const hint = alternate ? `코드마다 방향을 번갈아 가요. 상행은 6번줄에서 1번줄까지 올라가고, 다음 코드는 1번줄에서 같은 포지션을 거꾸로 6번줄까지 내려와요. 줄마다 두 음씩이에요${sevenOne ? '(하행은 6번줄 루트 다음 7까지)' : ''}.` : sevenOne ? '6번줄은 루트만 치고, 그다음 줄부터 (3·5) (7·1)을 두 음씩 번갈아 이어 가세요. b7(7)과 1은 같은 줄이에요. 6번줄까지 내려와 루트 다음 7까지 쳐요(내려올 때도 줄마다 5·3, 1·7). 손은 오른쪽으로 서서히 옮겨 가요.' : sweep ? '루트에서 시작해 줄마다 두 음씩 1→3→5→7→1… 1번줄까지 올라간 뒤 같은 길로 6번줄 루트까지 내려오세요. 줄을 넘어갈 때마다 손이 진행 방향으로 조금씩 옮겨 가요.' : complete || rootFret == null || currentString === 0 ? '루트를 찾은 뒤 같은 줄 기준으로 힌트가 표시됩니다.' : getChordToneHint(rootFret, currentString, current.degree);
  return {
    keepPrevious, setKeepPrevious, kept: stringSeq && keepPrevious ? kept.filter((item) => item.string !== currentString) : [],
    holdAdvance, setHoldAdvance, advance, noteMiss, restartChord: resetChord, stats, weakKeys, practiceWeak, clearStats, keySummary,
    practice, setPractice, pairing, setPairing, sweep, sevenOne, alternate, chordDirection, firstDirection, setFirstDirection, startAt, turn, position, lastFret, width, rangeStart, rangeEnd, moveStart, setRangeEnd, setSpan, setRange, shift, setShift, shiftBy, setShiftBy, offset,
    direction,
    progressionMode, setProgressionMode, keyLabel: (value) => keyLabel(value, progressionMode),
    keyOrder, setKeyOrder, key, setKey, string, setString, toneSet, setToneSet, showNames, setShowNames,
    chordFilter, setChordFilter, toggleChord, keyPool, setKeyPool, toggleKey, usesPool,
    progression, activeChords, chord, chordIndex, tones, step, found, wrongKey, click, activeStrings, complete, hint,
    target: complete ? `${chord.symbol} ✓` : `${chord.symbol} · ${current.degree}`,
    description: complete ? (chordIndex < lastIndex ? '다음 코드로 넘어갑니다' : '키 완성 · 다음 키를 준비합니다') : `${keyLabel(key, progressionMode)} ${chord.label} · ${sweep ? (sevenOne ? '7·1 묶음 · ' : '1·3/5·7 묶음 · ') : ''}${ask}`,
    status: `${chordIndex + 1}/${activeChords.length}`,
  };
}
