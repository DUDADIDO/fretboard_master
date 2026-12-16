import { describe, expect, it } from 'vitest';
import { getNoteAtFret } from './fretboard.js';
import { fretFrequency } from './guitarSound.js';
import { getChordTones } from './chords.js';
import { getIntervalPattern } from './intervals.js';
import { getPentatonicTargets } from './pentatonic.js';
import { CHART_KEYS, getHandPath, SEVEN_ONE_PER_STRING, SEVEN_ONE_TAIL_BELOW, getTwoFiveOne, keyLabel, nextPositionOffset } from './twoFiveOne.js';
import { ALL_NOTE_SPELLINGS, canonicalNote, getNotePool, noteLabel, selectableNotes, spellingPreference } from './notes.js';

describe('표준 튜닝과 지판', () => {
  it('개방현과 12/24프렛 옥타브를 계산한다', () => {
    expect([1, 2, 3, 4, 5, 6].map((s) => getNoteAtFret(s, 0))).toEqual(['E', 'B', 'G', 'D', 'A', 'E']);
    expect(getNoteAtFret(6, 12)).toBe('E');
    expect(getNoteAtFret(6, 24)).toBe('E');
  });
});

describe('직접 연습 음 목록', () => {
  it('기본음·샵·플랫을 별도 표기로 모두 포함한다', () => {
    expect(ALL_NOTE_SPELLINGS).toHaveLength(17);
    expect(ALL_NOTE_SPELLINGS).toEqual(expect.arrayContaining(['C#', 'Db']));
    expect(new Set(ALL_NOTE_SPELLINGS.map(canonicalNote)).size).toBe(12);
  });
});

describe('샵·플랫 동시 선택 표기', () => {
  it('출제된 음의 표기를 그대로 보여준다', () => {
    const pool = getNotePool({ natural: false, sharp: true, flat: true });
    expect(pool).toEqual(expect.arrayContaining(['C#', 'Db']));
    expect(noteLabel('C#', 'BOTH')).toBe('C#');
    expect(noteLabel('Db', 'BOTH')).toBe('Db');
    expect(selectableNotes('BOTH')).toEqual(expect.arrayContaining(['C#', 'Db']));
    expect(noteLabel('C#', spellingPreference('Db', 'BOTH'))).toBe('Db');
  });
});

describe('펜타토닉', () => {
  it('E 메이저 P1의 12개 위치에 모두 유효한 도수를 배정한다', () => {
    const targets = getPentatonicTargets('E', 'MAJOR', 1);
    expect(targets).toHaveLength(12);
    expect(targets.every((target) => target.degree)).toBe(true);
  });
});

describe('코드톤', () => {
  it.each([
    ['MAJ7', ['C', 'E', 'G', 'B']],
    ['MIN7', ['C', 'D#', 'G', 'A#']],
    ['DOM7', ['C', 'E', 'G', 'A#']],
  ])('C %s 음을 계산한다', (quality, expected) => {
    expect(getChordTones('C', quality).map((tone) => tone.note)).toEqual(expected);
  });

  it('6번줄의 모든 G가 C 코드의 5도 pitch class다', () => {
    const fifth = getChordTones('C', 'MAJ7')[2].note;
    expect([3, 15].map((fret) => getNoteAtFret(6, fret))).toEqual([fifth, fifth]);
  });

  it('양방향 5도와 G-B 경계를 보정한다', () => {
    expect(getIntervalPattern(6, '5')).toMatchObject({ thin: 0 });
    expect(getIntervalPattern(2, '3')).toMatchObject({ thick: 0, crossesGBoundary: true });
    expect(getIntervalPattern(3, '3')).toMatchObject({ thin: -4, crossesGBoundary: true });
  });
});

describe('ii-V-I', () => {
  it('차트 순서의 코드 이름을 그대로 만든다', () => {
    expect(CHART_KEYS.map((key) => getTwoFiveOne(key).map((chord) => chord.symbol).join(' '))).toEqual([
      'Dm7 G7 CΔ7', 'Gm7 C7 FΔ7', 'Cm7 F7 BbΔ7', 'Fm7 Bb7 EbΔ7', 'Bbm7 Eb7 AbΔ7', 'Ebm7 Ab7 DbΔ7',
      'Abm7 Db7 GbΔ7', 'C#m7 F#7 BΔ7', 'F#m7 B7 EΔ7', 'Bm7 E7 AΔ7', 'Em7 A7 DΔ7', 'Am7 D7 GΔ7',
    ]);
  });

  it('C 키 코드톤 표와 일치한다', () => {
    expect(getTwoFiveOne('C').map((chord) => chord.tones.map((tone) => tone.name))).toEqual([
      ['D', 'F', 'A', 'C'], ['G', 'B', 'D', 'F'], ['C', 'E', 'G', 'B'],
    ]);
  });

  it('Gb 키는 Cb으로 표기하되 지판 매칭은 B로 한다', () => {
    const [ii, V] = getTwoFiveOne('Gb');
    expect(ii.tones.map((tone) => tone.name)).toEqual(['Ab', 'Cb', 'Eb', 'Gb']);
    expect(V.tones[3]).toMatchObject({ name: 'Cb', note: 'B' });
  });

  it('B 키는 샵 계열로 표기한다', () => {
    expect(getTwoFiveOne('B')[2].tones.map((tone) => tone.name)).toEqual(['B', 'D#', 'F#', 'A#']);
  });
});

describe('포지션 이동', () => {
  it('정한 칸만큼 올리고 22프렛을 넘으면 처음 위치로 돌아온다', () => {
    expect(nextPositionOffset(0, 2, 8)).toBe(2);
    expect(nextPositionOffset(12, 2, 8)).toBe(14);
    expect(nextPositionOffset(14, 2, 8)).toBe(0);
  });
});

describe('루트에서 줄마다 두 음씩 이어 가는 경로', () => {
  const order = { MIN7: ['1', 'b3', '5', 'b7'], DOM7: ['1', '3', '5', 'b7'], MAJ7: ['1', '3', '5', '7'] };
  const pitch = (item) => [null, 24, 19, 15, 10, 5, 0][item.string] + item.fret;

  it('선생님 그림: C키 Dm7, 6번줄 10프렛 루트에서 오른쪽으로 서서히', () => {
    const path = getHandPath(getTwoFiveOne('C')[0].tones, 10, 'UP');
    expect(path.map((item) => `${item.string}-${item.fret}:${item.degree}`)).toEqual([
      '6-10:1', '6-13:b3', '5-12:5', '5-15:b7', '4-12:1', '4-15:b3', '3-14:5', '3-17:b7', '2-15:1', '2-18:b3', '1-17:5', '1-20:b7',
    ]);
    expect(path.map((item) => item.hand[0])).toEqual([10, 10, 12, 12, 12, 12, 14, 14, 15, 15, 17, 17]);
  });

  it.each(CHART_KEYS.flatMap((key) => getTwoFiveOne(key).map((chord) => [`${key} ${chord.symbol}`, chord])))('%s: 6번줄 루트 시작, 줄마다 두 음, 1357 순환, 지판 안', (_, chord) => {
    for (const start of [0, 3, 7, 12, 20]) {
      const path = getHandPath(chord.tones, start, 'UP');
      // 1번줄 끝음이 22프렛을 넘으면 그 한 음만 빠질 수 있다.
      expect([11, 12]).toContain(path.length);
      expect(path.at(-1).string).toBe(1);
      expect(path[0]).toMatchObject({ string: 6, degree: '1' });
      path.forEach((item, index) => {
        expect(item.string).toBe(6 - Math.floor(index / 2));
        expect(item.degree).toBe(order[chord.quality][index % 4]);
        expect(item.fret).toBeGreaterThanOrEqual(0);
        expect(item.fret).toBeLessThanOrEqual(24);
        if (index) expect(pitch(item)).toBeGreaterThan(pitch(path[index - 1]));
      });
    }
  });

  it('왕복은 같은 길로 6번줄 루트까지 돌아온다', () => {
    const dm7 = getTwoFiveOne('C')[0].tones;
    const up = getHandPath(dm7, 10, 'UP');
    const round = getHandPath(dm7, 10, 'UPDOWN');
    // 완전한 반대: 1번줄 마지막 음을 한 번 더 치고 같은 길로 내려온다.
    expect(round).toHaveLength(up.length * 2);
    expect(round.slice(up.length).map((item) => item.key)).toEqual([...up].reverse().map((item) => item.key));
    expect(round[up.length - 1].key).toBe(round[up.length].key);
    expect(round[0]).toMatchObject({ string: 6, degree: '1' });
    expect(round.at(-1).key).toBe('6-10');
  });

});

describe('6번줄은 루트만, 그 뒤 (3·5) (7·1): b7·1을 같은 줄에서', () => {
  const order = { MIN7: ['1', 'b3', '5', 'b7'], DOM7: ['1', '3', '5', 'b7'], MAJ7: ['1', '3', '5', '7'] };
  const pitch = (item) => [null, 24, 19, 15, 10, 5, 0][item.string] + item.fret;

  it('C키 Dm7, 6번줄 10프렛', () => {
    const path = getHandPath(getTwoFiveOne('C')[0].tones, 10, 'UP', SEVEN_ONE_PER_STRING);
    expect(path.map((item) => `${item.string}-${item.fret}:${item.degree}`)).toEqual([
      '6-10:1', '5-8:b3', '5-12:5', '4-10:b7', '4-12:1', '3-10:b3', '3-14:5', '2-13:b7', '2-15:1', '1-13:b3', '1-17:5',
    ]);
  });

  it('왕복이면 완전히 거꾸로 내려와 6번줄 루트 다음 7까지 친다 (내려올 때도 줄마다 5·3, 1·7)', () => {
    const dm7 = getTwoFiveOne('C')[0].tones;
    const up = getHandPath(dm7, 10, 'UP', SEVEN_ONE_PER_STRING);
    const round = getHandPath(dm7, 10, 'UPDOWN', SEVEN_ONE_PER_STRING, { tailBelow: SEVEN_ONE_TAIL_BELOW });
    expect(round).toHaveLength(up.length * 2 + 1);
    expect(round.slice(up.length, up.length * 2).map((item) => item.key)).toEqual([...up].reverse().map((item) => item.key));
    expect(round.slice(-2).map((item) => `${item.string}-${item.fret}:${item.degree}`)).toEqual(['6-10:1', '6-8:b7']);
    // 내려오는 길: (5·3) (1·7) (5·3) (1·7) (5·3) (1·7)
    const down = round.slice(up.length);
    expect(down.map((item) => item.degree)).toEqual(['5', 'b3', '1', 'b7', '5', 'b3', '1', 'b7', '5', 'b3', '1', 'b7']);
    expect([6, 5, 4, 3, 2, 1].map((string) => down.filter((item) => item.string === string).length)).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it.each(CHART_KEYS.flatMap((key) => getTwoFiveOne(key).map((chord) => [`${key} ${chord.symbol}`, chord])))('%s: 루트 하나 뒤 줄마다 (3·5) (7·1), 지판 안', (_, chord) => {
    for (const start of [0, 3, 7, 12, 20]) {
      const path = getHandPath(chord.tones, start, 'UP', SEVEN_ONE_PER_STRING);
      expect([10, 11]).toContain(path.length);
      expect(path.at(-1).string).toBe(1);
      // 왕복은 끝에 6번줄 루트 아래 7까지, 지판 안에 들어온다
      const round = getHandPath(chord.tones, start, 'UPDOWN', SEVEN_ONE_PER_STRING, { tailBelow: SEVEN_ONE_TAIL_BELOW });
      expect(round).toHaveLength(getHandPath(chord.tones, start, 'UP', SEVEN_ONE_PER_STRING, { tailBelow: SEVEN_ONE_TAIL_BELOW }).length * 2 + 1);
      expect(round.at(-1)).toMatchObject({ string: 6, degree: order[chord.quality][3] });
      expect(round.at(-1).fret).toBeGreaterThanOrEqual(0);
      expect(path[0]).toMatchObject({ string: 6, degree: '1' });
      path.forEach((item, index) => {
        expect(item.string).toBe(index ? Math.max(1, 5 - Math.floor((index - 1) / 2)) : 6);
        expect(item.degree).toBe(order[chord.quality][index % 4]);
        expect(item.fret).toBeGreaterThanOrEqual(0);
        expect(item.fret).toBeLessThanOrEqual(24);
        if (index) expect(pitch(item)).toBeGreaterThan(pitch(path[index - 1]));
        if (item.degree === '1' && index) expect(path[index - 1].string).toBe(item.string);
      });
    }
  });
});

describe('마이너 ii-V-i', () => {
  it('C 마이너: Dm7♭5 → G7 → Cm7', () => {
    expect(getTwoFiveOne('C', 'MINOR').map((chord) => `${chord.symbol}:${chord.tones.map((tone) => tone.name).join(' ')}`)).toEqual([
      'Dm7♭5:D F Ab C', 'G7:G B D F', 'Cm7:C Eb G Bb',
    ]);
  });

  it('Db·Gb 마이너는 겹내림표 없이 C#·F# 마이너로 적는다', () => {
    expect(keyLabel('Db', 'MINOR')).toBe('C# minor');
    expect(getTwoFiveOne('Gb', 'MINOR').map((chord) => chord.symbol)).toEqual(['G#m7♭5', 'C#7', 'F#m7']);
    const names = CHART_KEYS.flatMap((key) => getTwoFiveOne(key, 'MINOR').flatMap((chord) => chord.tones.map((tone) => tone.name)));
    expect(names.filter((name) => /bb|##/.test(name))).toEqual([]);
  });

  it.each(CHART_KEYS.flatMap((key) => getTwoFiveOne(key, 'MINOR').map((chord) => [`${key} ${chord.symbol}`, chord])))('%s: 두 훑기 경로 모두 1357 순환', (_, chord) => {
    for (const perString of [undefined, SEVEN_ONE_PER_STRING]) {
      const path = getHandPath(chord.tones, 7, 'UP', perString);
      expect(path.length).toBeGreaterThan(10);
      path.forEach((item, index) => expect(item.degree).toBe(chord.degrees[index % 4]));
    }
  });
});

describe('기타 소리 음높이', () => {
  it('표준 튜닝 개방현과 프렛 음높이', () => {
    expect([6, 5, 4, 3, 2, 1].map((string) => Math.round(fretFrequency(string, 0) * 100) / 100)).toEqual([82.41, 110, 146.83, 196, 246.94, 329.63]);
    expect(fretFrequency(1, 5)).toBeCloseTo(440, 6);
    expect(fretFrequency(6, 12)).toBeCloseTo(fretFrequency(6, 0) * 2, 6);
  });
});

describe('ii-V-I 번갈아 6→1 / 1→6', async () => {
  const { getHandPath, getTwoFiveOne, alternateDirection } = await import('./twoFiveOne.js');
  it('코드마다 상행·하행을 번갈아 간다', () => {
    expect([0, 1, 2, 3, 4].map((turn) => alternateDirection(turn))).toEqual(['UP', 'DOWN', 'UP', 'DOWN', 'UP']);
  });
  it('하행은 같은 포지션 상행 경로를 거꾸로: 1번줄에서 시작해 6번줄 루트로 끝난다', () => {
    const g7 = getTwoFiveOne('C')[1].tones;
    const up = getHandPath(g7, 5, 'UP');
    const down = getHandPath(g7, 5, 'DOWN');
    expect(down.map((item) => item.key)).toEqual([...up].reverse().map((item) => item.key));
    expect(down[0].string).toBe(1);
    expect(down.at(-1)).toMatchObject({ string: 6, degree: '1' });
  });
});

describe('번갈아 모드 첫 방향', async () => {
  const { alternateDirection } = await import('./twoFiveOne.js');
  it('하행 시작이면 1→6부터 번갈아 간다', () => {
    expect([0, 1, 2, 3].map((turn) => alternateDirection(turn, 'DOWN'))).toEqual(['DOWN', 'UP', 'DOWN', 'UP']);
  });
  it('번갈아 7·1: 상행은 6번줄 루트에서 시작, 하행은 같은 길을 거꾸로 내려와 루트 다음 7에서 끝난다', () => {
    const [dm, g7] = getTwoFiveOne('C');
    const up = getHandPath(dm.tones, 5, 'UP', SEVEN_ONE_PER_STRING, { tailBelow: 1 }).map((t) => t.key);
    expect(up.slice(0, 3)).toEqual(['6-10', '5-8', '5-12']);
    const down = getHandPath(g7.tones, 5, 'DOWN', SEVEN_ONE_PER_STRING, { tailBelow: 1 });
    expect(down.slice(-2).map((t) => `${t.key}:${t.degree}`)).toEqual(['6-3:1', '6-1:b7']);
  });
  it('1번줄 끝음이 지판 밖이면 그 음만 빼고 포지션은 유지한다 (Eb키 Fm7 13프렛)', () => {
    const [fm7] = getTwoFiveOne('Eb');
    const up = getHandPath(fm7.tones, 13, 'UP');
    expect(up[0].key).toBe('6-13');
    expect(up.at(-1).key).toBe('1-20');
    expect(up).toHaveLength(11);
    const round = getHandPath(fm7.tones, 13, 'UPDOWN');
    expect(round.at(-1).key).toBe('6-13');
  });
  it('자동 위치: 6번줄 1–12프렛 루트에서 다 들어가면 거기서, 잘리면 한 옥타브 위', () => {
    const root = (key, index, dir = 'UP', ps, tb = 0) => getHandPath(getTwoFiveOne(key)[index].tones, null, dir, ps, { tailBelow: tb }).find((t) => t.degree === '1' && t.string === 6).fret;
    expect(root('C', 0)).toBe(10); // Dm7
    expect(root('Eb', 0)).toBe(1); // Fm7 1·3: 1프렛에서 다 들어감
    expect(root('Eb', 0, 'UP', SEVEN_ONE_PER_STRING, 1)).toBe(13); // Fm7 7·1: 5번줄 b3이 0프렛 아래라 13
    expect(root('Bb', 1, 'DOWN', SEVEN_ONE_PER_STRING, 1)).toBe(13); // F7 하행: 루트 아래 7이 지판 밖이라 13
  });
});
