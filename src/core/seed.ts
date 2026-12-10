// Demo projects that match the design screens. Built through the same model
// functions the app uses, so links and hashes are real.
import { coveredText, hashText, uid } from './model';
import { line, PLAN_STAMPS, preset, rect } from './sketch';
import type { Beat, Character, Comment, Frame, LookRef, Project, ScriptLine, Setup } from './types';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const PEOPLE: Record<string, { name: string; color: string }> = {
  NV: { name: 'Nila Varma', color: '#7A4A2A' },
  AM: { name: 'Arjun M.', color: '#2F6F6A' },
  SK: { name: 'Sara K.', color: '#A7741C' },
  PR: { name: 'Priya R.', color: '#55703A' },
  JR: { name: 'Jai R.', color: '#6B4A6E' },
};
export const ME = 'NV';

type Spec = string; // "A:text" action, "C:" cue, "P:" paren, "D:" dialogue, "T:" transition

function scene(num: string, heading: string, ...body: Spec[]): ScriptLine[] {
  const out: ScriptLine[] = [{ id: uid('sc'), type: 'scene', text: heading, sceneNumber: num }];
  const map = { A: 'action', C: 'character', P: 'parenthetical', D: 'dialogue', T: 'transition' } as const;
  body.forEach((b) => out.push({ id: uid('ln'), type: map[b[0] as keyof typeof map], text: b.slice(2) }));
  return out;
}

function frame(p: Partial<Frame> & Pick<Frame, 'sceneId' | 'code' | 'order'>, aspect: number, art: string): Frame {
  return {
    id: uid('fr'), caption: '', shotSize: 'WS', angle: 'Eye level', movement: 'Static', lens: '35mm', duration: 3,
    subject: '', notes: '', covers: [], coversHash: '', coversText: '', strokes: preset(art, aspect), ...p,
  };
}

function lowTide(now: number): Project {
  const aspect = 2.39;
  const S: ScriptLine[][] = [
    scene('1', 'EXT. KOCHI BACKWATERS - DAWN', 'A:The 5:40 ferry crosses under the unfinished bridge, cranes lit like a second city.', 'A:On the wheelhouse roof, a hand-painted board: VYPIN - FORT KOCHI.'),
    scene('2', 'INT. FERRY - WHEELHOUSE - DAY', 'A:MEERA (40s) steers with two fingers. Her father\'s photo is taped above the compass, faded to blue.', 'C:MEERA', 'D:Fourteen minutes. He did it in twelve.'),
    scene('3', 'EXT. FORT KOCHI JETTY - DAY', 'A:Passengers file off. Office bags, fish baskets, a bicycle.'),
    scene('4', 'INT. FERRY - TICKET BOOTH - DAY', 'A:JOSEPH (60s) counts the last book of tickets. He licks his thumb for every one.', 'C:JOSEPH', 'D:Forty-one. After forty years.'),
    scene('5', 'EXT. FORT KOCHI JETTY - NIGHT', 'A:A notice on the jetty post: SERVICE ENDS AT MIDNIGHT. A girl, ANU (16), boards without a ticket, a school bag held like a shield.'),
    scene('6', 'INT. FERRY - DECK - NIGHT', 'A:Meera finds Anu behind the life jackets.', 'C:MEERA', 'D:Where are you going?', 'C:ANU', 'D:Across.'),
    scene('7', 'INT. FERRY - WHEELHOUSE - NIGHT', 'A:Meera reaches for the radio. Stops.', 'C:JOSEPH', 'D:The jetty police are still awake.', 'C:MEERA', 'D:So am I.'),
    scene('8', 'EXT. BACKWATER CHANNEL - NIGHT', 'A:The ferry leaves the lit channel and turns toward the old islands.'),
    scene('9', 'INT. FERRY - DECK - NIGHT', 'A:Joseph shows Anu how to tie a bowline. Neither says why.'),
    scene('10', 'EXT. FORT KOCHI JETTY - NIGHT', 'A:The empty jetty. A guard looks at the ferry\'s wake and writes something down.', 'A:He radios it in, then thinks better of it and turns the radio down.'),
    scene('11', 'INT. FERRY - DECK - NIGHT', 'A:Anu sleeps sitting up. Joseph puts his coat over her knees.', 'C:JOSEPH', 'P:(quietly)', 'D:She has her mother\'s way of not asking.', 'C:MEERA (O.S.)', 'D:You knew her mother?', 'A:Joseph doesn\'t answer.'),
    scene('12', 'EXT. BACKWATER CHANNEL - NIGHT', 'A:Island jetties slide past, one after another, lamps out.'),
    scene('13', 'INT. FERRY - WHEELHOUSE - NIGHT', 'A:Meera checks the chart. Vypin is the next light.', 'C:ANU', 'D:Don\'t stop at Vypin.', 'C:MEERA', 'D:Everybody stops at Vypin.', 'C:ANU', 'D:Please.', 'A:Meera looks at her for a long moment. The engine fills the silence.'),
    scene('14', 'EXT. VYPIN JETTY - NIGHT',
      'A:The ferry noses against tyres hung on the jetty wall. A single sodium lamp. Nobody waiting, except one man, ROY (50s), coat buttoned to the throat.',
      'A:Anu sees him. Steps back from the rail.',
      'C:ANU', 'D:That\'s him.',
      'C:MEERA', 'P:(eyes on the jetty)', 'D:Then we don\'t stop.',
      'C:JOSEPH', 'D:We always stop at Vypin.',
      'C:MEERA', 'D:ഇതാണ് അവസാനത്തെ യാത്ര.',
      'A:Meera pulls the throttle back. The jetty slides past, close enough to touch. Roy\'s eyes find Anu\'s. She doesn\'t look away.'),
    scene('15', 'INT. FERRY - WHEELHOUSE - CONTINUOUS', 'A:Joseph fills the doorway. He doesn\'t come in.', 'C:JOSEPH', 'D:Your father stopped at Vypin for thirty-one years.', 'C:MEERA', 'D:I know how long.'),
    scene('16', 'EXT. HARBOUR - NIGHT', 'A:A patrol boat\'s searchlight sweeps the harbour mouth.'),
    scene('17', 'INT. PATROL BOAT - NIGHT', 'A:Rain on the glass. An OFFICER reads the ferry\'s number off a clipboard.', 'C:OFFICER', 'P:(into radio)', 'D:Return the vessel. Repeat, return the vessel.'),
    scene('18', 'EXT. UNDER THE BRIDGE - NIGHT', 'A:The engine coughs and dies under the new bridge. Silence. Concrete overhead.', 'C:JOSEPH', 'D:The night her father drowned, the engine stopped right here.', 'A:Anu looks at Meera. Meera looks at the water.'),
    scene('19', 'EXT. BACKWATER - PRE-DAWN', 'A:Meera rows the last stretch, the way her father did, oars wrapped in cloth.'),
    scene('20', 'EXT. ISLAND JETTY - DAWN', 'A:A jetty nobody uses. Meera ties a bowline without looking.'),
    scene('21', 'EXT. ISLAND JETTY - DAWN', 'A:Anu steps off at a jetty of her own choosing. She doesn\'t look back. Then she does.'),
    scene('22', 'EXT. KOCHI BACKWATERS - DAWN', 'A:Dawn. The bridge opens. The ferry is tied up, empty, bright.'),
  ];
  const script = S.flat();
  const sc = (n: string) => script.find((l) => l.type === 'scene' && l.sceneNumber === n)!.id;
  const s14 = S[13];
  const [, a1, a2, , anuD, , meeraP, meeraD, , josephD, , mlD, a3] = s14;
  mlD.lang = 'ml';
  mlD.gloss = 'This is the last trip.';
  [a2, josephD, a3].forEach((l) => (l.rev = 'blue'));

  const characters: Character[] = [
    {
      id: uid('ch'), name: 'Meera', short: 'M', desc: 'Ferry pilot, 40s', age: '40s', role: 'Lead', traits: ['Stubborn', 'Quiet', 'Loyal'],
      profile: {
        look: 'Sun-dark, hair tied back, her father\'s watch on a wrist too thin for it. Steers with two fingers.',
        personality: 'Says less than she means. Funny only with Joseph.',
        wants: 'To run the last ferry tonight exactly the way her father did.',
        needs: 'To let the route end, and choose something for herself.',
        flaw: 'Rules as a way of not feeling. She will not ask for help.',
        backstory: 'Took over the Vypin route at nineteen, the year her father drowned when the engine died under the old bridge.',
        voice: 'Short sentences. Malayalam when it matters.',
        arc: 'From keeping the route to giving it away: she takes Anu across, off the timetable.',
        relationships: 'Joseph taught her the river. Anu reminds her of who she was before the route.',
      },
    },
    { id: uid('ch'), name: 'Anu', short: 'An', desc: 'Runaway, 16' },
    { id: uid('ch'), name: 'Joseph', short: 'J', desc: 'Deckhand, 60s' },
    { id: uid('ch'), name: 'Roy', short: 'R', desc: "Anu's father, 50s" },
  ];
  const [M, An, J, R] = characters.map((c) => c.id);
  const b = (act: number, label: string, text: string, strand: 'A' | 'B', chars: string[], scenes: string[]): Beat => ({ id: uid('bt'), act, label, text, strand, characterIds: chars, sceneIds: scenes.map(sc) });
  const beats: Beat[] = [
    b(0, 'Opening image', 'The 5:40 ferry crosses under the unfinished bridge, cranes lit like a second city.', 'A', [M], ['1']),
    b(0, 'Set-up', 'Meera runs the route she inherited from her father. Joseph counts the last tickets.', 'A', [M, J], ['2', '3', '4']),
    b(0, 'Catalyst', 'Notice on the jetty: service ends at midnight. A girl boards without a ticket.', 'A', [M, An], ['5']),
    b(0, 'Debate', "Meera should hand Anu to the jetty police. She doesn't.", 'A', [M, An], ['6', '7']),
    b(1, 'Break into two', 'Meera takes the ferry off its route, toward the old islands.', 'A', [M], ['8']),
    b(1, 'B story', 'Joseph teaches Anu to tie a bowline. Neither says why.', 'B', [J, An], ['9']),
    b(1, 'Fun and games', 'Night stops at island jetties nobody uses any more.', 'A', [M, An, J], ['10', '11', '12', '13']),
    b(1, 'Midpoint', "Anu's father is waiting at Vypin. He is why she ran.", 'A', [M, An, R], ['14']),
    b(2, 'Bad guys close in', 'Harbour patrol on the radio: return the vessel.', 'A', [M], ['15', '16', '17']),
    b(2, 'All is lost', 'The engine dies under the bridge.', 'A', [M, An, J], ['18']),
    b(2, 'Dark night', 'Joseph tells the story of the night her father drowned.', 'B', [J, M], ['18']),
    b(3, 'Break into three', 'Meera rows the last stretch the way her father did.', 'A', [M, An], ['19']),
    b(3, 'Finale', 'Anu steps off at a jetty of her own choosing.', 'A', [An], ['20', '21']),
    b(3, 'Final image', 'Dawn. The bridge opens. The ferry is tied up, empty, bright.', 'A', [], ['22']),
  ];

  const setups: Setup[] = [
    { id: uid('su'), sceneId: sc('14'), letter: 'A', description: 'From the wheelhouse, looking out to the jetty', color: '#E06473' },
    { id: uid('su'), sceneId: sc('14'), letter: 'B', description: 'On deck, reverse toward the jetty', color: '#6FC2BC' },
    { id: uid('su'), sceneId: sc('14'), letter: 'C', description: 'Jetty, ferry passing', color: '#E0A93B' },
  ];
  const [sA, sB, sC] = setups.map((s) => s.id);
  const stamp = (f: Frame, oldText?: string): Frame => {
    const text = oldText ?? coveredText(script, f.covers);
    return { ...f, coversText: text, coversHash: hashText(text) };
  };
  const id14 = sc('14');
  const frames: Frame[] = [
    stamp(frame({ sceneId: id14, code: '14A', order: 0, caption: 'The ferry noses against the jetty. Roy waits under the lamp.', shotSize: 'WS', angle: 'Low angle', lens: '24mm', duration: 6, setupId: sA, subject: 'Ferry, jetty, Roy', covers: [a1.id, josephD.id] }, aspect, 'ferry-wide')),
    stamp(frame({ sceneId: id14, code: '14B', order: 1, caption: 'Anu sees him. Steps back from the rail.', shotSize: 'MCU', angle: 'Eye level', lens: '50mm', duration: 3, setupId: sB, subject: 'Anu', covers: [anuD.id] }, aspect, 'bust-mcu')),
    stamp(frame({ sceneId: id14, code: '14C', order: 2, caption: "MEERA: Then we don't stop.", shotSize: 'CU', angle: 'Through glass', movement: 'Slow push in', lens: '75mm', duration: 4, setupId: sA, subject: 'Meera', covers: [meeraP.id, meeraD.id], notes: 'Shoot through the wheelhouse glass, sodium lamp sliding across it. Hold her profile until the throttle insert.' }, aspect, 'cu-glass')),
    stamp(frame({ sceneId: id14, code: '14D', order: 3, caption: 'Roy, small, under the lamp.', shotSize: 'OTS', angle: 'Over Anu', lens: '40mm', duration: 5, setupId: sB, subject: 'Roy', covers: [a2.id] }, aspect, 'ots-jetty'), 'Anu sees him. Roy waits, watching.'),
    stamp(frame({ sceneId: id14, code: '14E', order: 4, caption: 'Meera pulls the throttle back.', shotSize: 'Insert', angle: 'Top down', lens: '100mm', duration: 2, setupId: sA, subject: 'Throttle, hand', covers: [mlD.id] }, aspect, 'insert-throttle')),
    stamp(frame({ sceneId: id14, code: '14F', order: 5, caption: "The jetty slides past. Roy's eyes find Anu's.", shotSize: 'WS', angle: 'Jetty level', movement: 'Pan left', lens: '32mm', duration: 8, setupId: sC, subject: 'Ferry, Roy', covers: [a3.id] }, aspect, 'jetty-pan'), "Meera pulls the throttle back. The jetty slides past. Roy's eyes find Anu's."),
  ];
  const id15 = sc('15');
  const s15 = S[14];
  frames.push(
    stamp(frame({ sceneId: id15, code: '15A', order: 0, caption: 'Joseph fills the doorway.', shotSize: 'MS', subject: 'Joseph, Meera', lens: '32mm', duration: 8, covers: [s15[1].id] }, aspect, 'two-shot')),
    stamp(frame({ sceneId: id15, code: '15B', order: 1, caption: 'Meera at the wheel.', shotSize: 'CU', angle: 'Through glass', lens: '75mm', duration: 7, subject: 'Meera', covers: [s15[5].id] }, aspect, 'cu-glass')),
    stamp(frame({ sceneId: id15, code: '15C', order: 2, caption: "The father's photo.", shotSize: 'Insert', lens: '100mm', duration: 6, subject: 'Photo' }, aspect, 'note')),
    stamp(frame({ sceneId: id15, code: '15D', order: 3, caption: 'The bridge, far ahead.', shotSize: 'EWS', lens: '24mm', duration: 10, subject: 'Bridge' }, aspect, 'bridge')),
  );

  const look: LookRef[] = [
    { id: uid('lk'), title: 'City across the water', kind: 'light', sceneLabel: 'Sc 1, 10-14', sceneIds: [sc('1')], note: 'The only cool light in the film. Keep it far away.', paint: 'city', palette: ['#0E1A22', '#1F3A44', '#C9852C', '#8FA3A0', '#E7B56A'], frameIds: [], source: 'Own photo · Fort Kochi, 30 Oct · scouting' },
    { id: uid('lk'), title: 'Vypin jetty lamp', kind: 'light', sceneLabel: 'Sc 14', sceneIds: [id14], note: 'Sodium practical, one source. Faces fall off into black.', paint: 'lamp', palette: ['#0F0B08', '#2A1A10', '#8A4A1C', '#C9852C', '#F6D7A0'], frameIds: [frames[0].id, frames[3].id], source: 'Own photo · Vypin, 2 Nov · scouting', tall: true },
    { id: uid('lk'), title: 'Backwater, 5:50', kind: 'colour', sceneLabel: 'Sc 22', sceneIds: [sc('22')], note: 'Final image. Haze, no sun disc, no colour above 40% saturation.', paint: 'haze', palette: ['#D9CFCB', '#BDB9B4', '#8FA3A0', '#6D6A66', '#E9DED7'], frameIds: [], source: 'Own photo · Kumbalangi, 3 Nov' },
    { id: uid('lk'), title: 'Wheelhouse at night', kind: 'places', sceneLabel: 'Sc 13, 15', sceneIds: [sc('13'), id15], note: 'Old fluorescent tube, a little green. Practical on camera.', paint: 'wheelhouse', palette: ['#0F1512', '#1E2A24', '#5E7D6A', '#A9C2B0', '#2D3A33'], frameIds: [], source: 'Own photo · KSWTD ferry, 4 Nov' },
    { id: uid('lk'), title: 'Under the new bridge', kind: 'places', sceneLabel: 'Sc 18', sceneIds: [sc('18')], note: 'Concrete reads as the antagonist: hard, grey, silent.', paint: 'bridge', palette: ['#2B3136', '#4A535A', '#6E7A82', '#1A1E21', '#8E979C'], frameIds: [], source: 'Own photo · Goshree, 4 Nov' },
    { id: uid('lk'), title: 'Rain on the wheelhouse glass', kind: 'light', sceneLabel: 'Sc 17', sceneIds: [sc('17')], note: 'For the patrol-boat scene, if it rains. Do not add it.', paint: 'rain', palette: ['#141A20', '#2A333B', '#8C7A5E', '#C4B08A', '#4E5A63'], frameIds: [], source: 'Link · reference still' },
  ];

  const comments: Comment[] = [
    { id: uid('cm'), target: { kind: 'scene', id: id14 }, author: 'Arjun', authorId: 'AM', text: 'Roy should get one line here?', at: now - 26 * MIN },
    { id: uid('cm'), target: { kind: 'scene', id: id14 }, author: 'Nila', authorId: 'NV', text: 'No. Silence is stronger. Let the throttle answer.', at: now - 12 * MIN, parentId: undefined },
    { id: uid('cm'), target: { kind: 'beat', id: beats[7].id }, author: 'Arjun', authorId: 'AM', text: 'If Roy speaks, the scene becomes about him. Keep him silent; let the jetty do it.', at: now - 2 * DAY },
    { id: uid('cm'), target: { kind: 'beat', id: beats[7].id }, author: 'Nila', authorId: 'NV', text: 'Agreed. One look, then the throttle.', at: now - 2 * DAY + HOUR },
  ];
  comments[1].parentId = comments[0].id;

  return {
    id: 'low-tide', title: 'Low Tide', kind: 'feature', subtitle: 'Feature · Draft 3',
    status: { label: 'Blue pages', tone: 'rev', rev: 'blue' }, footer: '', members: ['NV', 'AM', 'SK'], folder: 'Features',
    cover: 'ferry-wide', updatedAt: now - 30 * MIN, draft: 'Draft 3', aspect, format: 'screenplay',
    logline: 'On the last night before a new bridge ends her ferry route, a Kochi ferry pilot agrees to carry one final passenger: a runaway girl who needs to cross before morning.',
    theme: 'What you owe the people who taught you the way across.',
    structure: 'Save the Cat',
    acts: [{ name: 'Act One', pages: 'Pages 1-25' }, { name: 'Act Two A', pages: 'Pages 25-55' }, { name: 'Act Two B', pages: 'Pages 55-85' }, { name: 'Act Three', pages: 'Pages 85-104' }],
    characters, places: [
      {
        id: uid('pl'), name: 'Vypin Jetty', note: 'Sodium lamp, tyres on the wall', desc: 'Concrete jetty, one sodium lamp, old tyres hung on the wall as fenders. Generator access from the ticket shed; tide changes the height by a metre.',
        plan: [rect(80, 420, 840, 150, { width: 9 }), line(80, 420, 80, 140, { width: 9 }), rect(120, 160, 180, 130, { width: 3 }), ...PLAN_STAMPS.Tree(780, 180), ...PLAN_STAMPS.Camera(620, 650), ...PLAN_STAMPS.Actor(500, 470)],
        labels: [{ id: uid('lb'), x: 210, y: 225, text: 'Ticket shed' }, { id: uid('lb'), x: 500, y: 540, text: 'Jetty' }, { id: uid('lb'), x: 500, y: 700, text: 'Water' }],
      },
      {
        id: uid('pl'), name: 'Ferry', note: 'Fluorescent tube, chart table', desc: 'Old wooden passenger ferry. Wheelhouse up front (tight: nothing wider than 32mm), open deck behind it. Built as a set on a gimbal for the wheelhouse scenes.',
        plan: [rect(120, 120, 760, 520, { width: 9 }), line(120, 300, 880, 300, { width: 9 }), ...PLAN_STAMPS.Door(500, 300), ...PLAN_STAMPS.Window(300, 120), ...PLAN_STAMPS.Window(700, 120), ...PLAN_STAMPS.Table(260, 210), ...PLAN_STAMPS.Camera(720, 420), ...PLAN_STAMPS.Actor(500, 200), ...PLAN_STAMPS.Actor(440, 470)],
        labels: [{ id: uid('lb'), x: 650, y: 210, text: 'Wheelhouse' }, { id: uid('lb'), x: 300, y: 560, text: 'Deck' }],
      },
    ],
    sceneMeta: {
      [id14]: {
        story: "The ferry noses into Vypin. Under the lamp, a man is waiting: Roy, Anu's father. Anu steps back. Meera sees it all, and for the first time in thirty years she doesn't stop.",
        cues: [
          { id: uid('cue'), kind: 'music', title: 'Engine theme, low', desc: 'Cello drone under the engine; drops out completely when Meera pulls the throttle.', length: '0:45' },
          { id: uid('cue'), kind: 'camera', title: 'Slow push through the glass', desc: 'From the wheelhouse, slow push in on Meera through the wet glass while the jetty slides past.' },
        ],
      },
    },
    schedule: [
      { id: uid('day'), date: '2027-01-11', call: '17:30', sceneIds: [sc('5'), sc('10'), sc('14')], notes: 'Night exteriors at the jetty. Rain towers on standby.' },
      { id: uid('day'), date: '2027-01-12', call: '14:00', sceneIds: [sc('2'), sc('7'), sc('13'), sc('15')], notes: 'Wheelhouse set on the gimbal.' },
    ],
    beats, script, revision: { current: 'blue', date: '08 Dec 2026' }, lockedPages: false,
    setups, frames, look,
    lookNotes: [
      { id: uid('ln'), label: 'Rule', text: 'Night is not blue. Night is sodium orange on black water. Teal only from the city, far away.', serif: true, by: 'NV' },
      { id: uid('ln'), label: 'Lenses', text: 'Anamorphic 2x. 40mm on deck; nothing wider than 32mm inside the wheelhouse.' },
      { id: uid('ln'), label: 'Sound', text: 'Engine as score. When it stops in Sc 18, nothing replaces it for 40 seconds.' },
    ],
    palette: [
      { name: 'Water', hex: '#0E1A22' }, { name: 'Far city', hex: '#1F3A44' }, { name: 'Sodium', hex: '#C9852C' },
      { name: 'Skin, lit', hex: '#E7B56A' }, { name: 'Hull', hex: '#3A2A22' }, { name: 'Dawn haze', hex: '#8FA3A0' },
    ],
    treatment: { pages: [], brand: [], client: '', views: '' },
    av: { title: '', versions: [], targets: {}, rows: [], wps: 2.6 },
    comments, rounds: [{ number: 1, label: 'Table read', sentTo: 'Cast', status: 'open' }], approvals: [], ai: false,
    blocking: {
      [id14]: {
        set: 'ferry-jetty',
        notes: ['ferry drifts past, 2 knots'],
        marks: [
          { id: uid('mk'), kind: 'camera', label: 'A', x: 285, y: 705, angle: -8, setupId: sA },
          { id: uid('mk'), kind: 'camera', label: 'B', x: 470, y: 430, angle: 28, setupId: sB },
          { id: uid('mk'), kind: 'camera', label: 'C', x: 905, y: 880, angle: 196, setupId: sC },
          { id: uid('mk'), kind: 'actor', label: 'M', x: 360, y: 700, angle: 0 },
          { id: uid('mk'), kind: 'actor', label: 'An', x: 545, y: 500, angle: 0 },
          { id: uid('mk'), kind: 'actor', label: 'J', x: 440, y: 880, angle: 0 },
          { id: uid('mk'), kind: 'actor', label: 'R', x: 805, y: 600, angle: 0 },
        ],
      },
    },
  };
}

function ondu(now: number): Project {
  const aspect = 16 / 9;
  const script = scene('1', 'INT. CHENNAI KITCHEN - PRE-DAWN', 'A:Amma makes filter coffee for her son on his first day at work.');
  const sid = script[0].id;
  const arts = ['kitchen', 'filter', 'drip', 'doorway', 'pour', 'drink', 'bus', 'endcard'];
  const names = ['Kitchen, pre-dawn', 'Filter, steam', 'Decoction drip', 'Son in doorway', 'The pour', 'They drink', 'Street, bus', 'End card'];
  const durs = [3, 2.5, 3, 4, 3.5, 4.5, 4, 5];
  const frames: Frame[] = arts.map((a, i) => frame({ sceneId: sid, code: String(i + 1), order: i, caption: names[i], duration: durs[i], shotSize: ['WS', 'CU', 'Macro', 'MS', 'CU', 'MS', 'WS', 'Pack'][i], lens: ['35mm', '75mm', '100mm', '35mm', '75mm', '35mm', '35mm', '75mm'][i] }, aspect, a));
  const rows = [
    ['Kitchen, pre-dawn', 'Pre-dawn. A Chennai kitchen, lights off. Steel tumbler and dabara on the counter catch the first blue light.', 'SFX: distant temple bell. Ceiling fan.', 3.0, 2.0, null],
    ['Filter, steam', "CU: Amma's hands unscrew the coffee filter. Steam.", 'SFX: metal on metal.', 2.5, null, null],
    ['Decoction drip', 'Macro: the decoction drips, slow.', 'MUSIC: one nadaswaram phrase, held.', 3.0, null, null],
    ['Son in doorway', 'Her son, 20s, in the doorway, backpack on. First day at work.', 'AMMA (V.O.): Sit. Five minutes.', 4.0, 3.0, null],
    ['The pour', "The pour: tumbler to dabara at arm's length, the long pull.", 'SFX: the pour. Music lifts.', 3.5, 3.0, 2.0],
    ['They drink', "They drink. He is late. He doesn't mind.", 'SON: ...Five minutes.', 4.5, null, null],
    ['Street, bus', 'Sunrise hits the street. He runs for the bus, grinning.', 'MUSIC builds.', 4.0, 2.0, null],
    ['End card', 'End card: the Ondu pack on the counter in morning light.', 'VO: Ondu. The first five minutes.', 5.0, 5.0, 4.0],
  ] as const;
  const av = rows.map((r, i) => ({ id: uid('av'), title: r[0], frameId: frames[i].id, video: r[1], audio: r[2], durations: { '30s': r[3], '15s': r[4], '6s': r[5] } as Record<string, number | null> }));
  const f = (i: number) => frames[i].id;
  const comments: Comment[] = [
    { id: uid('cm'), target: { kind: 'frame', id: f(4) }, author: 'Priya R.', authorId: 'PR', org: 'Ondu', text: 'Love this. Can the pour be the hero? Hold it longer in the 15.', at: now - 3 * DAY, pin: { x: 0.35, y: 0.6 } },
    { id: uid('cm'), target: { kind: 'frame', id: f(1) }, author: 'Priya R.', authorId: 'PR', org: 'Ondu', text: 'Our filter is brass, not steel. Small thing, but the brand team will ask.', at: now - 8 * MIN, pin: { x: 0.68, y: 0.48 } },
    { id: uid('cm'), target: { kind: 'board', id: 'board' }, author: 'Jai R.', authorId: 'JR', org: 'Northfold', text: 'Legal: the end card needs the 1-second hold for the supers.', at: now - HOUR },
  ];
  comments.push({ id: uid('cm'), target: { kind: 'frame', id: f(4) }, author: 'Nila Varma', authorId: 'NV', text: "Done: 3.0s in the 15, taken from the son's entrance.", at: now - 3 * DAY + 2 * HOUR, parentId: comments[0].id });

  const tp = (title: string, layout: 'split' | 'text', art: string, blocks: Project['treatment']['pages'][number]['blocks']) => ({ id: uid('tp'), title, layout, art, blocks });
  return {
    id: 'ondu-first-light', title: 'Ondu — First Light', kind: 'commercial', subtitle: 'Commercial · 30s + 15s + 6s',
    status: { label: 'Pitch due Fri 12 Dec', tone: 'velvet' }, footer: 'Round 2 with client', members: ['NV', 'PR'], folder: 'Ad pitches 2026',
    cover: 'pour', updatedAt: now - 8 * MIN, draft: 'Round 2', aspect, format: 'av',
    logline: "A mother's filter coffee buys her son five minutes on his first day at work.", theme: 'The first five minutes belong to her.', structure: '30-second spot',
    acts: [{ name: 'Hook', pages: '0-5s' }, { name: 'Tension', pages: '5-15s' }, { name: 'Turn', pages: '15-25s' }, { name: 'End card', pages: '25-30s' }],
    characters: [{ id: uid('ch'), name: 'Amma', short: 'Am', desc: 'Mother, 50s' }, { id: uid('ch'), name: 'Son', short: 'S', desc: 'First job, 20s' }],
    places: [], beats: [], script, revision: { current: null, date: '' }, lockedPages: false,
    setups: [], frames, look: [], lookNotes: [], palette: [{ name: 'Cream', hex: '#F6EFE4' }, { name: 'Roast', hex: '#231A15' }, { name: 'Brass', hex: '#8A6440' }, { name: 'Decoction', hex: '#C78A2E' }],
    treatment: {
      client: 'Ondu', views: 'Last opened by Northfold · 2 h ago · 6 min on Approach', brand: ['#F6EFE4', '#231A15', '#8A6440', '#C78A2E'],
      pages: [
        tp('Cover', 'split', 'kitchen-dark', [{ kind: 'text', eyebrow: 'Ondu Coffee · Director\'s treatment', heading: 'First Light', body: 'Nila Varma for Northfold' }]),
        tp('The idea', 'text', '', [{ kind: 'text', eyebrow: '01 — The idea', heading: 'Before the city wakes up, she gives him five minutes.', body: 'Every Chennai morning has a pour. This one is the last before he leaves for his first job. We sell the coffee by selling the five minutes it buys.' }]),
        tp('Approach', 'split', 'kitchen-dark', [
          { kind: 'text', eyebrow: '02 — Approach', heading: 'The first five minutes belong to her.', body: 'We shoot one real kitchen, before sunrise, in available light. No dolly, no crane: a 35mm on sticks and a 75mm on the shoulder. The camera behaves like a guest who has been told to sit down.\n\nEvery cut is motivated by sound: the filter, the pour, the bus. Music arrives only when the coffee does.' },
          { kind: 'frames', frameIds: [f(1), f(3), f(4)] },
        ]),
        tp('Light', 'split', 'haze', [{ kind: 'text', eyebrow: '03 — Light', heading: 'Blue, then gold.', body: 'The film starts in the blue minute before dawn and ends in the first direct sun. The pour is the hinge.' }, { kind: 'palette' }]),
        tp('Casting', 'text', '', [{ kind: 'text', eyebrow: '04 — Casting', heading: 'Real hands.', body: 'Amma is cast from home cooks, not models. We need hands that have done this ten thousand times.' }]),
        tp('Board', 'text', '', [{ kind: 'text', eyebrow: '05 — Board', heading: 'Eight frames, one pour.', body: '' }, { kind: 'frames', frameIds: frames.map((x) => x.id) }]),
        tp('Sound', 'text', '', [{ kind: 'text', eyebrow: '06 — Sound', heading: 'Metal on metal.', body: 'A temple bell, a ceiling fan, the filter. One nadaswaram phrase, held until the pour.' }]),
        tp('Cutdowns', 'text', '', [{ kind: 'text', eyebrow: '07 — Cutdowns', heading: 'Thirty, fifteen, six.', body: 'The pour survives every version.' }, { kind: 'timing' }]),
        tp('About Nila', 'text', '', [{ kind: 'text', eyebrow: '08 — Director', heading: 'Nila Varma', body: 'Director of Low Tide. Ten years of commercials for brands that would rather be remembered than noticed.' }]),
      ],
    },
    av: { title: 'First Light', versions: ['30s', '15s', '6s'], targets: { '30s': 30, '15s': 15, '6s': 6 }, rows: av, wps: 2.6 },
    comments,
    rounds: [{ number: 1, label: 'Round 1', sentTo: 'Northfold Agency', status: 'changes', snapshot: frames.map((x, i) => ({ ...x, duration: i === 4 ? 2.5 : x.duration, caption: i === 4 ? 'The pour (short)' : x.caption })) }, { number: 2, label: 'Round 2', sentTo: 'Northfold Agency', status: 'open' }],
    approvals: [], ai: false,
  } as Project;
}

function light(now: number, o: Partial<Project> & Pick<Project, 'id' | 'title' | 'kind' | 'subtitle' | 'status' | 'footer' | 'members' | 'cover'>): Project {
  const script = scene('1', 'INT. SOMEWHERE - DAY', 'A:Start here.');
  return {
    updatedAt: now - DAY, draft: 'Draft 1', aspect: 16 / 9, format: 'screenplay', logline: '', theme: '', structure: 'Three-act',
    acts: [{ name: 'Act One', pages: '' }, { name: 'Act Two', pages: '' }, { name: 'Act Three', pages: '' }],
    characters: [], places: [], beats: [], script, revision: { current: null, date: '' }, lockedPages: false, setups: [], frames: [], look: [], lookNotes: [], palette: [],
    treatment: { pages: [], brand: [], client: '', views: '' }, av: { title: '', versions: [], targets: {}, rows: [], wps: 2.6 }, comments: [], rounds: [], approvals: [], ai: false,
    ...o,
  };
}

export function buildSeed(now = Date.now()): Project[] {
  return [
    ondu(now),
    lowTide(now),
    light(now, { id: 'salt-signal', title: 'Salt & Signal', kind: 'series', subtitle: 'Series · Episodes 1-6', status: { label: 'Writers room', tone: 'plain' }, footer: 'Ep 2 outline · 14 beats', members: ['AM', 'JR'], cover: 'two-shot', folder: 'Features', updatedAt: now - DAY }),
    light(now, { id: 'late-bus', title: 'The Late Bus', kind: 'short', subtitle: 'Short · 12 min', status: { label: 'Locked', tone: 'success' }, footer: 'Shooting 18 Jan', members: ['NV'], cover: 'bus', updatedAt: now - 2 * DAY }),
    light(now, { id: 'paper-kites', title: 'Paper Kites', kind: 'music video', subtitle: 'Music video · 3:40', status: { label: 'Treatment', tone: 'plain' }, footer: '4 references · 0 frames', members: ['NV', 'SK'], cover: 'note', folder: 'Music videos', updatedAt: now - 3 * DAY }),
    light(now, { id: 'ondu-monsoon', title: 'Ondu — Monsoon', kind: 'commercial', subtitle: 'Commercial · brief', status: { label: 'Brief', tone: 'plain' }, footer: 'Created yesterday', members: ['NV'], cover: 'kitchen', folder: 'Ad pitches 2026', updatedAt: now - DAY - HOUR, format: 'av', av: { title: 'Monsoon', versions: ['30s', '15s', '6s'], targets: { '30s': 30, '15s': 15, '6s': 6 }, rows: [], wps: 2.6 } }),
  ];
}
