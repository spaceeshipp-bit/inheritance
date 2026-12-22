// DEV ONLY. A match's worth of secret log for the mock server, so
// ?mock=...&phase=results ends on a real diary and a real front page, written
// by the same code as the server's (shared/story). &house=manor|carehome|
// parlour|cruise picks the paper, &story=N its wording.
import { MISHEARD, QUICKCHAT } from '../../../shared/constants.js';
import { mapById } from '../../../shared/map.js';
import { writeDiary } from '../../../shared/story/diary.js';
import type { StoryInput } from '../../../shared/story/facts.js';
import { writeFrontPage } from '../../../shared/story/paper.js';
import type { CousinInfo, DiaryPage, FinalResult, FrontPage, LogEvent, Moment } from '../../../shared/types.js';

/** A finished match handed to the page by a test (tests/e2e/storyshots.ts), shown instead of the made-up one. */
export interface GivenEvening { cousins: CousinInfo[]; names: Record<string, string>; grandmaId: string; map: string; result: FinalResult }
export const givenEvening = (): GivenEvening | null => (window as { __mockEvening?: GivenEvening }).__mockEvening ?? null;

const pos = { x: 0, y: 0, z: 0 };

export function mockStory(o: { cousins: CousinInfo[]; names: Record<string, string>; grandma: string; house: string | null; seed: number }, r: Omit<FinalResult, 'diary' | 'paper'>): { diary: DiaryPage; paper: FrontPage } {
  const id = o.cousins.map((c) => c.id);
  const at = (i: number): string => id[i % id.length];
  const name = (x: string): string => o.names[x] ?? o.cousins.find((c) => `item-${c.item}` === x)?.itemName ?? x.replace(/^heirloom-/, '');
  const item = (i: number): string => `item-${o.cousins[i % id.length].item}`;
  const events: LogEvent[] = [
    { t: 20, kind: 'compliment', by: at(1), line: QUICKCHAT.cousin[0] },
    { t: 22, kind: 'will', target: at(1), moved: 5, via: 'bless' },
    { t: 24, kind: 'shove', by: at(1), victim: at(2), pos, seen: false },
    { t: 40, kind: 'steal', by: at(3), item: item(2), owner: at(2), pos, seen: false },
    { t: 62, kind: 'plant', by: at(3), item: item(2), owner: at(2), pos, seen: false },
    { t: 70, kind: 'found', item: item(2), owner: at(2), plant: 4, visit: 0 },
    { t: 72, kind: 'will', target: at(2), moved: -5, via: 'tut' },
    { t: 72, kind: 'accuse', target: at(2), crime: 4, visit: 0 },
    { t: 85, kind: 'break', by: at(0), heirloom: 'heirloom-teapot', favourite: true, pos, seen: false },
    { t: 85, kind: 'catapult', by: at(0), heirloom: 'heirloom-teapot' },
    { t: 96, kind: 'heard', by: at(4), line: 4, said: QUICKCHAT.cousin[4], heard: MISHEARD[4][0], seen: true },
    { t: 104, kind: 'rude', by: at(3), emote: 'moon', at: o.grandma, atNana: true, seen: false },
    { t: 120, kind: 'wish', by: at(0), wish: 'tea' },
    { t: 122, kind: 'will', target: at(0), moved: 10, via: 'bless' },
    { t: 140, kind: 'buried', by: at(1), victim: at(4), coffin: 'the Eternal Rest Deluxe (10% off)' },
    { t: 150, kind: 'tattle', by: at(1), accused: at(4) },
  ];
  const moments: Moment[] = [
    { kind: 'love-you-nana', t: 24, actor: at(1), victim: at(2), text: '' },
    { kind: 'framed', t: 72, actor: at(3), victim: at(2), text: '' },
    { kind: 'catapult', t: 85, actor: at(0), text: '' },
    { kind: 'behind-her-back', t: 104, actor: at(3), text: '' },
  ];
  const input: StoryInput = {
    seed: o.seed, map: mapById(o.house).id, events, moments, cousins: id, grandma: o.grandma, name, shares: r.shares, sabotage: r.sabotage,
    votes: r.votes, votedWorst: r.votedWorst, grandmaScore: r.grandmaScore,
  };
  return { diary: writeDiary(input), paper: writeFrontPage(input) };
}
