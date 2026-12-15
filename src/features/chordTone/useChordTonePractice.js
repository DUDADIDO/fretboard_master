import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStoredState } from '../../hooks/useStoredState.js';
import { CHORDS, getChordToneHint, getChordTones } from '../../utils/chords.js';
import { getNotePool, isSamePitchClass, noteLabel, spellingPreference } from '../../utils/notes.js';

const RANDOM_SEQ = 'RANDOM_SEQ';

export function useChordTonePractice(noteTypes, preference = 'BOTH') {
  const [quality, setQuality] = useStoredState('fretmaster.chordTone.quality', 'MAJ7');
  const [practice, setPractice] = useStoredState('fretmaster.chordTone.practice', 'DIRECT');
  const [root, setRoot] = useStoredState('fretmaster.chordTone.root', 'C');
  const [string, setString] = useStoredState('fretmaster.chordTone.string', 6);
  const [step, setStep] = useState(0);
  const [rootFret, setRootFret] = useState(null);
  const [found, setFound] = useState(new Set());
  // 이전 줄 유지: 같은 코드에서 앞서 끝낸 줄의 코드톤(1·3·5·7)을 지판에 계속 보여 준다. [{ key, string, degree }]
  const [keepPrevious, setKeepPrevious] = useStoredState('fretmaster.chordTone.keepPrevious', true);
  const [kept, setKept] = useState([]);
  const [wrongKey, setWrongKey] = useState(null);
  const rootPool = useMemo(() => getNotePool(noteTypes), [noteTypes]);
  const tones = useMemo(() => getChordTones(root, quality), [quality, root]);
  const pickRandomRoot = useCallback(() => rootPool[Math.floor(Math.random() * rootPool.length)] ?? 'C', [rootPool]);

  const reset = useCallback(() => { setStep(0); setRootFret(null); setFound(new Set()); setWrongKey(null); }, []);
  useEffect(reset, [quality, root, string, practice, reset]);
  useEffect(() => setKept([]), [quality, root, practice, keepPrevious]);
  // 순차 진행에서 6번줄로 돌아오면 한 바퀴가 끝난 것이므로 새로 쌓는다.
  useEffect(() => { if (string === 6 && practice !== 'DIRECT') setKept([]); }, [string, practice]);
  useEffect(() => {
    if (practice !== RANDOM_SEQ) return;
    setRoot(pickRandomRoot());
    setString(6);
  }, [pickRandomRoot, practice]);

  const advanceAssignment = useCallback(() => {
    if (practice === 'RANDOM') {
      setRoot(pickRandomRoot()); setString(1 + Math.floor(Math.random() * 6));
    } else if (practice === 'STRING_SEQ') setString((value) => value === 1 ? 6 : value - 1);
    else if (practice === RANDOM_SEQ) {
      if (string > 1) setString((value) => value - 1);
      else { setString(6); setRoot(pickRandomRoot()); }
    }
    else if (practice === 'FULL_SEQ') {
      if (string > 1) setString(string - 1);
      else { setString(6); setRoot(rootPool[(Math.max(0, rootPool.indexOf(root)) + 1) % rootPool.length] ?? 'C'); }
    } else reset();
  }, [pickRandomRoot, practice, reset, root, rootPool, string]);

  const click = useCallback((node) => {
    if (node.string !== string || found.has(node.key) || step >= tones.length) return;
    const expected = tones[step];
    if (!isSamePitchClass(node.note, expected.note)) {
      setWrongKey(node.key); window.setTimeout(() => setWrongKey((key) => key === node.key ? null : key), 500); return;
    }
    if (step === 0) setRootFret(node.fret);
    setFound((previous) => new Set(previous).add(node.key));
    if (step < tones.length - 1) setStep(step + 1);
    else {
      setStep(tones.length);
      if (keepPrevious) {
        const entries = [...found, node.key].map((key, index) => ({ key, string, degree: tones[index].degree }));
        setKept((previous) => [...previous.filter((item) => item.string !== string), ...entries]);
      }
      window.setTimeout(advanceAssignment, 850);
    }
  }, [advanceAssignment, found, keepPrevious, step, string, tones]);

  const complete = step >= tones.length;
  const current = tones[Math.min(step, tones.length - 1)];
  const derivedPreference = spellingPreference(root, preference);
  return {
    keepPrevious, setKeepPrevious, kept: keepPrevious ? kept.filter((item) => item.string !== string) : [],
    quality, setQuality, practice, setPractice, root, setRoot, string, setString, step, rootFret, tones, found, wrongKey, click,
    target: complete ? `${noteLabel(root, preference)} ${CHORDS[quality].label} ✓` : `${noteLabel(root, preference)} ${CHORDS[quality].label} · ${current.degree}`,
    description: complete ? '코드톤 완성 · 다음 세트를 준비합니다' : `${string}번 줄에서 ${current.degree} (${noteLabel(current.note, derivedPreference)})를 찾으세요`,
    status: `${Math.min(step + 1, 4)}/4 · ${CHORDS[quality].degrees.map((degree, index) => index < step ? `${degree} ✓` : index === step ? `${degree} ●` : degree).join('  ')}`,
    hint: complete ? '완성! 실제 음정 기준으로 네 코드톤을 모두 찾았습니다.' : getChordToneHint(rootFret ?? 0, string, current.degree), activeStrings: [string], complete,
  };
}
