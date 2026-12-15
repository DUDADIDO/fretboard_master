import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MODES, LEGACY_MODE, NOTE_MODES, navModeFor } from '../constants/modes.js';
import { createFretboard, BASIC_MAX_FRET, MAX_FRET } from '../utils/fretboard.js';
import { getPitchClass, noteLabel, spellingPreference } from '../utils/notes.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { useStoredState } from '../hooks/useStoredState.js';
import { semitoneToName, useMicPitch } from '../hooks/useMicPitch.js';
import { useMetronome } from '../hooks/useMetronome.js';
import MetronomeBar from '../components/MetronomeBar.jsx';
import { useTheme } from '../hooks/useTheme.js';
import { fretSemitone, loadGuitar, playFret, playRight, playWrong, WRONG_SOUND_MS } from '../utils/guitarSound.js';
import { judgeHeard } from '../utils/noteTracker.js';
import { useNotePractice } from '../features/notePractice/useNotePractice.js';
import { useThirdPractice } from '../features/thirdPractice/useThirdPractice.js';
import { usePentatonicPractice } from '../features/pentatonic/usePentatonicPractice.js';
import { useChordTonePractice } from '../features/chordTone/useChordTonePractice.js';
import { useDirectPractice } from '../features/directPractice/useDirectPractice.js';
import { useTwoFiveOnePractice } from '../features/twoFiveOne/useTwoFiveOnePractice.js';
import DesktopLayout from '../components/layout/DesktopLayout.jsx';
import MobileLayout from '../components/layout/MobileLayout.jsx';
import RotateDevice from '../components/layout/RotateDevice.jsx';
import AppBar from '../components/AppBar.jsx';
import Overlay from '../components/Overlay.jsx';
import HelpDialog from '../components/HelpDialog.jsx';
import QuizHeader from '../components/QuizHeader.jsx';
import Fretboard from '../components/fretboard/Fretboard.jsx';
import GlobalControls from '../components/controls/GlobalControls.jsx';
import StringSelector from '../components/controls/StringSelector.jsx';
import ThirdControls from '../components/controls/ThirdControls.jsx';
import PentatonicControls, { PentatonicActions } from '../components/controls/PentatonicControls.jsx';
import { Field, Section, Segmented, Switch } from '../components/controls/ControlPrimitives.jsx';
import { resetReview } from '../utils/srs.js';
import { disconnect as disconnectLog, getConfig as getLogConfig, pendingCount, practiceLog } from '../utils/practiceLog.js';
import ChordToneControls from '../components/controls/ChordToneControls.jsx';
import DirectPracticeControls from '../components/controls/DirectPracticeControls.jsx';
import TwoFiveOneControls from '../components/controls/TwoFiveOneControls.jsx';
import MicControls from '../components/controls/MicControls.jsx';
import ChordDegreeProgress from '../components/ChordDegreeProgress.jsx';
import DirectPracticePanel from '../components/DirectPracticePanel.jsx';
import TwoFiveOneProgress from '../components/TwoFiveOneProgress.jsx';

const board = createFretboard();

export default function PracticePage() {
  const { mode: routeMode } = useParams();
  const valid = MODES.some((item) => item.id === routeMode);
  const mode = valid ? routeMode : 'all';
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 900px)');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [seenGuide, setSeenGuide] = useStoredState('fretmaster.seenGuide', false);
  const [helpOpen, setHelpOpen] = useState(!seenGuide);
  const [showFrets, setShowFrets] = useState(true);
  const [keepMarks, setKeepMarks] = useStoredState('fretmaster.keepMarks', true);
  const [soundOn, setSoundOn] = useStoredState('fretmaster.sound', true);
  // 오답 피드백: 화면을 안 봐도 틀린 걸 알 수 있게 버저 소리와 화면 흔들림
  const [wrongSound, setWrongSound] = useStoredState('fretmaster.wrongSound', true);
  const [wrongShake, setWrongShake] = useStoredState('fretmaster.wrongShake', true);
  // 정답 피드백: 기타 연습 중 모니터를 안 봐도 소리가 제대로 인식됐는지 알 수 있게 띵 소리와 초록 번쩍임
  const [rightSound, setRightSound] = useStoredState('fretmaster.rightSound', true);
  const shakeRef = useRef(null);
  const damageRef = useRef(null);
  const rightRef = useRef(null);
  // 실전 연습: 진짜 기타처럼 지판과 정답/오답 색만. 프렛 번호·이전에 누른 음·칸 글자(음이름·도수)를 모두 숨긴다.
  const [realPractice, setRealPractice] = useStoredState('fretmaster.realPractice', false);
  const fretNumbers = showFrets && !realPractice;
  const holdMarks = keepMarks && !realPractice;
  // 브라우저는 사용자가 한 번 누른 뒤에야 소리를 낼 수 있어서, 첫 입력 때 기타 소리를 받아 온다.
  useEffect(() => {
    window.addEventListener('pointerdown', loadGuitar, { once: true });
    return () => window.removeEventListener('pointerdown', loadGuitar);
  }, []);
  const [theme, setTheme] = useTheme();
  // 지판 보기 범위. 저장된 값이 없으면 휴대폰은 자동, PC는 전체
  const [storedView, setView] = useStoredState('fretmaster.view', null);
  const view = storedView ?? (isMobile ? 'AUTO' : 'FULL');
  const [skin, setSkin] = useStoredState('fretmaster.skin', { wood: 'rosewood', inlay: 'dot', material: 'pearl' });
  const [flashKey, setFlashKey] = useState(null);
  const flashTimer = useRef(null);
  const [noteTypes, setNoteTypes] = useState({ natural: true, sharp: false, flat: false });
  const preference = noteTypes.flat && !noteTypes.sharp ? 'FLAT' : noteTypes.sharp && !noteTypes.flat ? 'SHARP' : 'BOTH';
  const [weakReview, setWeakReview] = useStoredState('fretmaster.weakReview', false);
  const base = useNotePractice(LEGACY_MODE[mode] ?? 'ALL', board, noteTypes, weakReview);
  const third = useThirdPractice(board, noteTypes, preference);
  const penta = usePentatonicPractice(preference);
  const chord = useChordTonePractice(noteTypes, preference);
  const direct = useDirectPractice();
  const twoFiveSweep = useTwoFiveOnePractice();
  const twoFiveSevenOne = useTwoFiveOnePractice('SEVEN_ONE');
  const twoFiveAlternate = useTwoFiveOnePractice('ALTERNATE');
  const isTwoFive = mode === 'two-five-one' || mode === 'two-five-one-71' || mode === 'two-five-one-alt';
  const twoFive = mode === 'two-five-one-71' ? twoFiveSevenOne : mode === 'two-five-one-alt' ? twoFiveAlternate : twoFiveSweep;

  const state = mode === 'third' ? third : mode === 'pentatonic' ? penta : mode === 'chord-tone' ? chord : isTwoFive ? twoFive : mode === 'direct' ? direct : base;
  const modeMeta = MODES.find((item) => item.id === mode);
  const navMode = navModeFor(mode);
  const isNoteMode = NOTE_MODES.includes(mode);
  // ii-V-I 패턴: 목록에는 ii-V-I 하나만 두고 설정에서 패턴을 고른다(패턴마다 주소가 다르다).
  // 패턴(왕복 / 번갈아 / 한 줄)과 같은 줄 묶음(7·1 / 1·3)을 따로 고른다.
  // 왕복은 묶음마다 주소가 다르고(two-five-one / two-five-one-71), 번갈아는 묶음을 설정으로 기억한다.
  const twoFivePatternValue = mode === 'two-five-one-alt' ? 'ALTERNATE' : mode === 'two-five-one-71' || twoFiveSweep.practice === 'SWEEP' ? 'ROUND' : 'STRING';
  const twoFivePairing = mode === 'two-five-one-alt' ? twoFiveAlternate.pairing : mode === 'two-five-one-71' ? '71' : twoFivePatternValue === 'ROUND' ? '13' : twoFiveAlternate.pairing;
  const goRound = (pairing) => {
    if (pairing === '71') navigate('/practice/two-five-one-71');
    else { twoFiveSweep.setPractice('SWEEP'); navigate('/practice/two-five-one'); }
  };
  const pickTwoFivePattern = (value) => {
    if (value === 'ROUND') goRound(twoFivePairing);
    else if (value === 'ALTERNATE') { twoFiveAlternate.setPairing(twoFivePairing); navigate('/practice/two-five-one-alt'); }
    else { twoFiveSweep.setPractice(value); navigate('/practice/two-five-one'); }
  };
  const pickTwoFivePairing = (value) => {
    if (twoFivePatternValue === 'ALTERNATE') twoFiveAlternate.setPairing(value);
    else goRound(value);
  };
  const TWO_FIVE_PATTERNS = {
    ROUND: ['6→1→6 왕복', '코드마다 6번줄 루트에서 1번줄까지 올라갔다가 같은 길로 6번줄까지 내려와요.'],
    ALTERNATE: ['코드마다 번갈아', 'Dm7 6→1 → G7 1→6 → CΔ7 6→1 … 코드가 바뀔 때마다 방향을 바꿔 이어 가요.'],
    STRING: ['한 줄 1·3·5·7', '정한 줄 하나에서 1 → 3 → 5 → 7 순서로 찾아요.'],
  };
  const TWO_FIVE_PAIRINGS = {
    71: ['7·1 같은 줄', '6번줄은 루트만, 그 뒤 줄마다 (3·5) (7·1). 예) Dm7: 6줄 10 → 5줄 8·12 → 4줄 10·12 …'],
    13: ['1·3 / 5·7 같은 줄', '6번줄부터 줄마다 (1·3) (5·7). 예) Dm7: 6줄 10·13 → 5줄 12·15 → 4줄 12·15 …'],
  };
  const twoFivePattern = (
    <>
      <Field label="패턴">
        <Segmented ariaLabel="ii-V-I 패턴" value={twoFivePatternValue} onChange={pickTwoFivePattern} options={Object.entries(TWO_FIVE_PATTERNS).map(([value, [label]]) => ({ value, label }))} />
        <p className="w-full text-xs leading-relaxed text-ink-soft">{TWO_FIVE_PATTERNS[twoFivePatternValue][1]}</p>
      </Field>
      {twoFivePatternValue !== 'STRING' && (
        <Field label="같은 줄 묶음">
          <Segmented ariaLabel="같은 줄에 둘 음" value={twoFivePairing} onChange={pickTwoFivePairing} options={Object.entries(TWO_FIVE_PAIRINGS).map(([value, [label]]) => ({ value, label }))} />
          <p className="w-full text-xs leading-relaxed text-ink-soft">{TWO_FIVE_PAIRINGS[twoFivePairing][1]}</p>
        </Field>
      )}
    </>
  );

  // 연습 일지 연동: 연결한 브라우저에서만 시간·정답률을 모은다 (연결 안 됐으면 아무것도 안 함).
  const logLabel = isNoteMode ? `${navMode.label} · ${modeMeta?.label}` : modeMeta?.label;
  const logArgs = [mode, navMode.id, logLabel];
  useEffect(() => () => practiceLog.end(), [mode]);
  useEffect(() => { if (state.wrongKey) practiceLog.miss(...logArgs); }, [state.wrongKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mode === 'direct') practiceLog.activity(...logArgs); }, [direct.target]); // eslint-disable-line react-hooks/exhaustive-deps
  const [logConnected, setLogConnected] = useState(() => Boolean(getLogConfig()));

  const press = useCallback((node) => {
    practiceLog.press(mode, navMode.id, logLabel);
    state.click(node);
    setFlashKey(node.key);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashKey(null), 700);
  }, [state, mode, navMode.id, logLabel]);
  const onNodeClick = useCallback((node) => {
    // 맞든 틀리든 누른 칸의 소리를 들려준다.
    if (soundOn) playFret(node.string, node.fret);
    press(node);
  }, [press, soundOn]);

  // 마이크: 실제 기타로 친 음을 듣고 지금 차례의 칸을 누른 것처럼 처리한다.
  // 어느 줄에서 쳤는지는 소리로 알 수 없어서, 차례가 정해진 모드(직접 연습·ii-V-I 훑기·1줄 코드톤)에서만 쓴다.
  // 화음 배음 때문에 옥타브를 헷갈릴 수 있어 같은 음이름이면 한 옥타브 차이까지 받아준다.
  const [micDevice, setMicDevice] = useStoredState('fretmaster.micDevice', '');
  const micMode = mode === 'direct' || mode === 'chord-tone' || (isTwoFive && twoFive.sweep);
  // 지금 차례의 음. 코드 사이 쉬는 순간처럼 차례가 없으면 null(판정하지 않음).
  const micTarget = () => {
    if (mode === 'direct') return { target: getPitchClass(direct.target) - 4, anyOctave: true };
    if (isTwoFive && twoFive.sweep) {
      const expected = twoFive.tones[twoFive.step];
      return expected && !twoFive.complete ? { target: fretSemitone(expected.string, expected.fret), expected } : null;
    }
    if (mode === 'chord-tone') {
      const expected = chord.tones[chord.step];
      return expected ? { target: getPitchClass(expected.note) - 4, anyOctave: true } : null;
    }
    return null;
  };
  // 맞는 음은 바로 처리한다. 돌려주는 true는 "오답 후보가 아님"이라는 뜻이다.
  const onHeard = (semitone) => {
    const turn = micTarget();
    if (!turn) return true;
    const verdict = judgeHeard(semitone, turn.target, turn);
    if (verdict === 'wrong') return false;
    if (verdict === 'ignore') return true;
    if (mode === 'direct') direct.next();
    else if (mode === 'chord-tone') {
      const candidates = board.filter((node) => node.string === chord.string && !chord.found.has(node.key) && (((fretSemitone(node.string, node.fret) - semitone) % 12) + 12) % 12 === 0);
      const node = candidates.sort((a, b) => Math.abs(fretSemitone(a.string, a.fret) - semitone) - Math.abs(fretSemitone(b.string, b.fret) - semitone))[0];
      if (node) press(node);
    } else press(board.find((node) => node.key === turn.expected.key));
    // 문제가 하나로 끝나는 직접 연습은 바로 완성 차임, 나머지는 한 음 띵(완성 차임은 아래 효과에서)
    right(mode === 'direct' ? 'done' : 'note');
    return true;
  };
  const onMissed = (semitone) => {
    const turn = micTarget();
    if (!turn || judgeHeard(semitone, turn.target, turn) !== 'wrong') return;
    practiceLog.miss(...logArgs);
    if (isTwoFive) twoFive.noteMiss();
    // 고개를 들었을 때 무엇을 잘못 쳤는지 바로 보이게 크게 띄운다.
    const name = (value) => turn.anyOctave ? semitoneToName(value).replace(/\d+$/, '') : semitoneToName(value);
    showNotice({ tone: 'wrong', text: `들린 음 ${name(semitone)}`, sub: `정답 ${name(turn.target)}` });
    damage();
  };
  const mic = useMicPitch(onHeard, micDevice, onMissed);
  // 화면 위쪽에 잠깐 크게 띄우는 알림(틀린 음, 키 완료 기록)
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(0);
  const showNotice = (value, ms = 1800) => {
    window.clearTimeout(noticeTimer.current);
    setNotice({ ...value, at: Date.now() });
    noticeTimer.current = window.setTimeout(() => setNotice(null), ms);
  };
  useEffect(() => {
    const summary = twoFive.keySummary;
    if (!isTwoFive || !summary || Date.now() - summary.at > 1000) return;
    const done = summary.chords - summary.fails;
    showNotice({ tone: 'right', text: `${summary.label} 완료`, sub: `코드당 평균 ${done ? (summary.ms / done / 1000).toFixed(1) : '-'}초 · 실수 ${summary.misses}${summary.fails ? ` · 시간 초과 ${summary.fails}` : ''}` }, 2600);
  }, [twoFive.keySummary]); // eslint-disable-line react-hooks/exhaustive-deps

  // 메트로놈: ii-V-I 훑기에서 박자에 맞춰 연습. 코드 넘김을 마디로 정하면 그 마디가 끝날 때 다음 코드로 넘어간다.
  const [bpm, setBpm] = useStoredState('fretmaster.metronome.bpm', 80);
  const [barsPerChord, setBarsPerChord] = useStoredState('fretmaster.251.barsPerChord', 0);
  const [chordBar, setChordBar] = useState(0);
  const chordBarStart = useRef(0);
  const live = useRef({});
  live.current = { twoFive, barsPerChord };
  const metronome = useMetronome(bpm, (bar) => {
    const { twoFive: current, barsPerChord: bars } = live.current;
    if (bar === 0) { current.restartChord(); chordBarStart.current = 0; setChordBar(0); return; } // 카운트인이 끝나면 지금 코드를 처음부터
    if (bars && bar - chordBarStart.current >= bars) { current.advance(); chordBarStart.current = bar; }
    setChordBar(bar - chordBarStart.current);
  });
  const metronomeMode = isTwoFive && twoFive.sweep;
  const timed = metronomeMode && metronome.running && barsPerChord > 0;
  useEffect(() => { if (!metronomeMode) metronome.stop(); }, [metronomeMode, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    [twoFiveSweep, twoFiveSevenOne, twoFiveAlternate].forEach((item) => item.setHoldAdvance(timed && item === twoFive));
    // 마디 넘김을 끄면 다 친 채 기다리던 코드는 바로 넘어간다.
    if (!timed && twoFive.complete) twoFive.advance();
  }, [timed]); // eslint-disable-line react-hooks/exhaustive-deps
  const damage = () => {
    if (wrongSound) { playWrong(); mic.pause(WRONG_SOUND_MS + 150); }
    damageRef.current?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
    if (wrongShake && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shakeRef.current?.animate([0, -12, 11, -9, 8, -5, 4, -2, 0].map((x, index) => ({ transform: `translate(${x}px, ${index % 2 ? 3 : -3}px)` })), { duration: 380, easing: 'ease-out' });
    }
  };
  useEffect(() => { if (state.wrongKey) damage(); }, [state.wrongKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const right = (kind) => {
    if (rightSound) playRight(kind);
    rightRef.current?.animate([{ opacity: 0 }, { opacity: kind === 'done' ? 1 : 0.55, offset: 0.15 }, { opacity: 0 }], { duration: kind === 'done' ? 700 : 320, easing: 'ease-out' });
  };
  // 마이크로 연습할 때 코드(문제) 하나를 끝내면 차임
  const finished = (isTwoFive && twoFive.complete) || (mode === 'chord-tone' && chord.complete);
  useEffect(() => { if (finished && mic.listening) window.setTimeout(() => right('done'), 140); }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!micMode) mic.stop(); }, [micMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const getModeNodeView = useCallback((node) => {
    const wrong = state.wrongKey === node.key;
    if (mode === 'third') {
      const keptTone = third.kept.find((item) => item.key === node.key);
      const root = (third.rootFret === node.fret && third.task.string === node.string) || Boolean(keptTone?.root);
      const correct = root || third.found.has(node.key) || Boolean(keptTone);
      return { disabled: !third.activeStrings.includes(node.string), wrong, correct, tone: root ? 'tone-root' : 'tone-third', label: wrong ? noteLabel(node.note, spellingPreference(third.task.note, preference)) : root ? '1' : correct ? (third.quality === 'MAJOR' ? '3' : 'b3') : '' };
    }
    if (mode === 'pentatonic') {
      const target = penta.targets.find((item) => item.key === node.key);
      const shown = penta.preview ? Boolean(target) : penta.found.has(node.key);
      const frets = penta.targets.map((item) => item.fret);
      const outsideWindow = node.fret < Math.min(...frets) || node.fret > Math.max(...frets);
      const currentClickable = penta.activeStrings.includes(node.string) && !outsideWindow;
      return { disabled: !currentClickable || penta.preview || penta.complete, wrong, correct: shown, hint: penta.hintKey === node.key, tone: target?.degree === '1' ? 'tone-root' : 'tone-penta', label: wrong ? noteLabel(node.note, spellingPreference(penta.root, preference)) : shown ? target?.degree : '' };
    }
    if (mode === 'chord-tone') {
      const foundIndex = [...chord.found].indexOf(node.key);
      const keptTone = chord.kept.find((item) => item.key === node.key);
      const correct = foundIndex >= 0 || Boolean(keptTone);
      const degree = foundIndex >= 0 ? chord.tones[foundIndex]?.degree : keptTone?.degree ?? '';
      const tone = degree === '1' ? 'tone-root' : degree?.includes('3') ? 'tone-third' : degree?.includes('5') ? 'tone-fifth' : 'tone-seventh';
      return { disabled: node.string !== chord.string, wrong, correct, tone, label: wrong ? noteLabel(node.note, spellingPreference(chord.root, preference)) : degree };
    }
    if (isTwoFive) {
      const hit = twoFive.found.find((item) => item.key === node.key) ?? twoFive.kept.find((item) => item.key === node.key);
      const degree = hit?.degree ?? '';
      const tone = degree === '1' ? 'tone-root' : degree.includes('3') ? 'tone-third' : degree.includes('5') ? 'tone-fifth' : 'tone-seventh';
      return { disabled: !twoFive.activeStrings.includes(node.string) || twoFive.complete, wrong, correct: Boolean(hit), tone, label: wrong ? noteLabel(node.note, spellingPreference(twoFive.key, preference)) : degree };
    }
    const baseFound = base.found.has(node.key) || base.kept.has(node.key);
    return { disabled: node.fret > BASIC_MAX_FRET || !base.activeStrings.includes(node.string), wrong, correct: baseFound, tone: 'tone-note', label: wrong ? noteLabel(node.note, spellingPreference(base.target, preference)) : baseFound ? noteLabel(base.target, preference) : '' };
  }, [base, chord, isTwoFive, mode, penta, preference, state.wrongKey, third, twoFive]);
  // 표시 유지를 끄면 실제 기타처럼 방금 누른 정답만 잠깐 보여주고 루트를 포함해 이전에 찾은 위치는 모두 숨긴다.
  const getNodeView = useCallback((node) => {
    const view = getModeNodeView(node);
    const revealed = holdMarks || node.key === flashKey || (mode === 'pentatonic' && penta.preview);
    const shown = view.correct && !revealed ? { ...view, correct: false, label: '' } : view;
    // 실전 연습에서는 맞으면 초록, 틀리면 빨강만. 도수 색·글자·힌트 표시는 없다.
    return realPractice ? { ...shown, label: '', hint: false, tone: shown.correct ? 'tone-note' : shown.tone } : shown;
  }, [flashKey, getModeNodeView, holdMarks, mode, penta.preview, realPractice]);

  // 자동: 음 찾기 모드는 출제 범위(0–12프렛), 펜타토닉은 지금 포지션 근처만. 나머지는 답을 미리 알려주지 않도록 전체.
  const range = useMemo(() => {
    const fixed = { LOW: [0, 12], MID: [5, 17], HIGH: [12, MAX_FRET] }[view];
    if (fixed) return fixed;
    if (view !== 'AUTO') return [0, MAX_FRET];
    if (isNoteMode) return [0, BASIC_MAX_FRET];
    if (mode === 'pentatonic') {
      const frets = penta.targets.map((item) => item.fret);
      const middle = Math.round((Math.min(...frets) + Math.max(...frets)) / 2);
      const from = Math.max(0, Math.min(MAX_FRET - 8, middle - 4));
      return [from, from + 8];
    }
    return [0, MAX_FRET];
  }, [isNoteMode, mode, penta.targets, view]);

  const target = useMemo(() => mode === 'all' || mode === 'one' || mode === 'multi' || mode === 'sequence' ? noteLabel(base.target, preference) : state.target, [base.target, mode, preference, state.target]);
  const settings = (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-4 p-5">
        <h3 className="text-lg font-bold text-ink">{navMode.label}</h3>
        {isNoteMode && <div className="control-stack"><Section title="연습 범위">
          <Field label="범위"><Segmented ariaLabel="음 찾기 범위" value={mode} onChange={(id) => navigate(`/practice/${id}`)} options={NOTE_MODES.map((id) => ({ value: id, label: MODES.find((item) => item.id === id).label }))} /></Field>
          <StringSelector mode={mode} oneString={base.oneString} setOneString={base.setOneString} multiStrings={base.multiStrings} setMultiStrings={base.setMultiStrings} />
        </Section>
        <Section title="약점 복습">
          <Switch label="약점 위주로 내기" description="틀리거나 오래 걸린 음은 몇 분 안에 다시, 잘 아는 음은 가끔 내요(6→1→6 순차 제외)" checked={weakReview} onChange={setWeakReview} />
          <button type="button" className="btn btn-dark self-start" onClick={() => { if (window.confirm('맞힌 기록을 모두 지울까요?')) resetReview(); }}>기록 초기화</button>
        </Section></div>}
        {mode === 'direct' && <DirectPracticeControls state={direct} />}
        {mode === 'third' && <ThirdControls state={third} preference={preference} />}
        {mode === 'pentatonic' && <PentatonicControls state={penta} preference={preference} />}
        {mode === 'chord-tone' && <ChordToneControls state={chord} preference={preference} />}
        {isTwoFive && <TwoFiveOneControls state={twoFive} pattern={twoFivePattern} />}
      </section>
      {/* 마이크로 기타를 치는 모드는 마이크와 정답·오답 피드백을 한 카드에. 정답 소리는 마이크로 들을 때만 울리므로 이때만 보여준다. */}
      <section className="card flex flex-col gap-4 p-5">
        {micMode && <h3 className="text-lg font-bold text-ink">기타로 연습</h3>}
        {micMode && <MicControls mic={mic} device={micDevice} setDevice={setMicDevice} />}
        <Section title={micMode ? '정답·오답 피드백' : '오답 피드백'}>
          {micMode && <Switch label="정답 소리" description="기타로 친 음이 맞으면 짧게 띵, 코드 하나를 끝내면 차임이 울려요. 화면 가장자리도 초록으로 번쩍여요" checked={rightSound} onChange={setRightSound} />}
          <Switch label="오답 소리" description="틀리면 버저가 울려요. 화면을 안 봐도 알 수 있어요" checked={wrongSound} onChange={setWrongSound} />
          <Switch label="화면 흔들림" description="틀리면 게임에서 맞은 것처럼 화면이 흔들려요" checked={wrongShake} onChange={setWrongShake} />
        </Section>
      </section>
      {logConnected && <section className="card flex flex-col gap-3 p-5">
        <h3 className="text-lg font-bold text-ink">연습 일지</h3>
        <p className="text-sm text-ink-soft">연결됨 · 이 브라우저에서 연습한 시간과 정답률을 일지로 보내요{pendingCount() ? ` (보낼 기록 ${pendingCount()}개)` : ''}</p>
        <button type="button" className="btn btn-dark self-start" onClick={() => { if (window.confirm('연습 일지 연결을 끊을까요?')) { disconnectLog(); setLogConnected(false); } }}>연결 끊기</button>
      </section>}
      {mode !== 'direct' && <section className="card flex flex-col gap-4 p-5">
        <h3 className="text-lg font-bold text-ink">공통 설정</h3>
        <GlobalControls noteTypes={noteTypes} setNoteTypes={setNoteTypes} showFrets={showFrets} setShowFrets={setShowFrets} keepMarks={keepMarks} setKeepMarks={setKeepMarks} realPractice={realPractice} setRealPractice={setRealPractice} soundOn={soundOn} setSoundOn={setSoundOn} skin={skin} setSkin={setSkin} theme={theme} setTheme={setTheme} view={view} setView={setView} />
      </section>}
    </div>
  );
  const controls = mode === 'pentatonic' ? <section className="control-panel card"><PentatonicActions state={penta} /></section>
    : metronomeMode ? <section className="control-panel card"><MetronomeBar metronome={metronome} bpm={bpm} setBpm={setBpm} barsPerChord={barsPerChord} setBarsPerChord={setBarsPerChord} chordBar={chordBar} /></section> : null;
  const headerStatus = mode === 'chord-tone' ? <ChordDegreeProgress degrees={chord.tones.map((tone) => tone.degree)} step={chord.step} /> : isTwoFive ? <TwoFiveOneProgress progression={twoFive.activeChords} chordIndex={twoFive.chordIndex} degrees={twoFive.tones.map((tone) => tone.degree)} step={twoFive.step} total={twoFive.sweep ? twoFive.tones.length : 0} /> : state.status;
  // 이전 줄 유지: 줄을 옮겨 가며 푸는 모드에서만 상단 바에 바로 껐다 켤 수 있게 둔다.
  const keepOwner = mode === 'sequence' ? base : mode === 'third' ? third : mode === 'chord-tone' ? chord
    : mode === 'pentatonic' && penta.practice !== 'FULL' ? penta : isTwoFive && !twoFive.sweep && twoFive.string === 'SEQ' ? twoFive : null;
  const header = <QuizHeader eyebrow={`${isNoteMode ? `${navMode.label} · ${modeMeta.label}` : modeMeta.label}${realPractice && mode !== 'direct' ? ' · 실전 연습' : ''}`} target={mode === 'direct' ? null : target} description={state.description} status={headerStatus} />;
  const fretboard = mode === 'direct' ? <DirectPracticePanel state={direct} mic={mic} /> : <Fretboard board={board} showFrets={fretNumbers} skin={skin} range={range} activeStrings={state.activeStrings} getNodeView={getNodeView} onNodeClick={onNodeClick} />;

  if (!valid) return <Navigate to="/practice/all" replace />;
  const Layout = isMobile ? MobileLayout : DesktopLayout;
  return (
    <>
      <div ref={shakeRef}>
      <Layout navigation={<AppBar navMode={navMode} mobile={isMobile} mic={micMode ? mic : null} realPractice={mode === 'direct' ? null : realPractice} onRealPractice={() => setRealPractice((value) => !value)} keepPrevious={keepOwner ? keepOwner.keepPrevious : null} onKeepPrevious={() => keepOwner?.setKeepPrevious((value) => !value)} onHelp={() => setHelpOpen(true)} onSettings={() => setSettingsOpen(true)} />} header={header} controls={controls} board={fretboard} />
      </div>
      <div ref={damageRef} aria-hidden="true" className="damage-flash" />
      <div ref={rightRef} aria-hidden="true" className="right-flash" />
      {notice && <div key={notice.at} role="status" className={`notice-toast ${notice.tone === 'wrong' ? 'is-wrong' : 'is-right'}`}><strong>{notice.text}</strong>{notice.sub && <span>{notice.sub}</span>}</div>}
      <Overlay open={settingsOpen} onClose={() => setSettingsOpen(false)} title="설정">{settings}</Overlay>
      <HelpDialog open={helpOpen} navMode={navMode} mode={mode} firstVisit={!seenGuide} onClose={() => { setHelpOpen(false); setSeenGuide(true); }} />
      {mode !== 'direct' && <RotateDevice />}
    </>
  );
}
