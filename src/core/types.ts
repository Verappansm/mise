// Mise domain model. The scene is the source of truth: everything else
// (beats, frames, shots, treatment blocks, comments) points at IDs, never copies.

export type ID = string;

export type ElementType =
  | 'scene'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition';

export const REVISION_ORDER = [
  'white', 'blue', 'pink', 'yellow', 'green', 'goldenrod', 'buff', 'salmon', 'cherry',
] as const;
export type RevisionColor = (typeof REVISION_ORDER)[number];

export type Lang = 'en' | 'ml' | 'hi' | 'ta' | 'te' | 'kn' | 'bn';

/** One element of the script. A `scene` element's id IS the scene id and never changes. */
export interface ScriptLine {
  id: ID;
  type: ElementType;
  text: string;
  /** Scene number shown on the page. Kept on the heading so numbers can lock. */
  sceneNumber?: string;
  lang?: Lang;
  /** English gloss shown under non-English dialogue. */
  gloss?: string;
  /** Revision colour in which this line last changed (draws the * mark). */
  rev?: RevisionColor;
  omitted?: boolean;
}

export const CHARACTER_FIELDS = [
  ['look', 'Look and build'],
  ['personality', 'Personality'],
  ['wants', 'Wants: what they chase'],
  ['needs', 'Needs: what they lack'],
  ['flaw', 'Fear or flaw'],
  ['backstory', 'Backstory'],
  ['voice', 'How they talk'],
  ['arc', 'Arc: how they change'],
  ['relationships', 'Relationships'],
] as const;
export type CharacterField = (typeof CHARACTER_FIELDS)[number][0];

export interface Character {
  id: ID;
  name: string;
  short: string;
  desc: string;
  age?: string;
  role?: string; // Lead, Supporting, Antagonist…
  traits?: string[];
  profile?: Partial<Record<CharacterField, string>>;
  image?: string; // photo or casting reference
  castAs?: string; // actor
}

export interface PlanLabel { id: ID; x: number; y: number; text: string }
/** A set or location. Scenes find their set by heading text ("INT. MEERA'S HOUSE - NIGHT"). */
export interface Place {
  id: ID;
  name: string;
  note: string;
  desc?: string;
  images?: string[];
  /** Floor plan / set drawing in a 1000-wide space at 4:3. */
  plan?: Stroke[];
  labels?: PlanLabel[];
}

export const CUE_KINDS = [
  ['music', 'Background music'],
  ['song', 'Song'],
  ['dance', 'Dance'],
  ['fight', 'Fight or action'],
  ['stunt', 'Stunt'],
  ['camera', 'Camera move'],
  ['sound', 'Sound effect'],
  ['vfx', 'VFX'],
] as const;
export type CueKind = (typeof CUE_KINDS)[number][0];
/** Music, sequences and camera ideas attached to a scene (optionally to one line). */
export interface Cue { id: ID; kind: CueKind; title: string; desc: string; lineId?: ID; length?: string }
export interface SceneMeta { story?: string; cues?: Cue[]; episodeId?: ID; act?: number }
export interface Episode { id: ID; number: number; title: string }
export interface ShootDay { id: ID; date: string; sceneIds: ID[]; call?: string; notes?: string }

export interface Beat {
  id: ID;
  act: number; // index into project.acts
  label: string; // e.g. "MIDPOINT"
  text: string;
  strand: 'A' | 'B';
  characterIds: ID[];
  sceneIds: ID[];
}

export interface Act { name: string; pages: string }

export interface Point { x: number; y: number; p: number }
export type Layer = 'camera' | 'figures' | 'line' | 'tone';
export interface Stroke {
  id: ID;
  kind: 'free' | 'line' | 'rect' | 'ellipse' | 'arrow';
  layer: Layer;
  color: string;
  width: number;
  opacity: number;
  points: Point[];
  /** Hatch fill for closed shapes (stand-in tone). */
  hatch?: boolean;
}

export interface Setup { id: ID; sceneId: ID; letter: string; description: string; color: string }

/** A frame is also a shot: "Shots and frames are the same items". */
export interface Frame {
  id: ID;
  sceneId: ID;
  code: string; // 14A
  order: number;
  caption: string;
  shotSize: string;
  angle: string;
  movement: string;
  lens: string;
  duration: number; // seconds
  setupId?: ID;
  subject: string;
  notes: string;
  /** Script line IDs this frame covers. */
  covers: ID[];
  /** Hash of covered lines' text when the frame was drawn or last reviewed. */
  coversHash: string;
  /** Text of covered lines at that moment, so we can show the diff. */
  coversText: string;
  strokes: Stroke[];
  /** Reference photo (data URL) shown under the drawing. */
  ref?: string;
}

export interface LookRef {
  id: ID;
  title: string;
  kind: 'light' | 'colour' | 'places' | 'wardrobe' | 'lenses';
  sceneLabel: string;
  sceneIds: ID[];
  note: string;
  /** Simple painted reference: gradient stops, used when no photo is uploaded. */
  paint: string;
  image?: string; // data URL of an uploaded photo
  palette: string[];
  frameIds: ID[];
  source: string;
  tall?: boolean;
}

export interface LookNote { id: ID; label: string; text: string; serif?: boolean; by?: string }
export interface Swatch { name: string; hex: string }

export type TreatmentBlock =
  | { kind: 'text'; eyebrow: string; heading: string; body: string }
  | { kind: 'frames'; frameIds: ID[] }
  | { kind: 'references'; refIds: ID[] }
  | { kind: 'palette' }
  | { kind: 'script'; sceneId: ID }
  | { kind: 'timing' };

export interface TreatmentPage {
  id: ID;
  title: string;
  layout: 'split' | 'text' | 'full';
  art: string; // paint id for the left half
  blocks: TreatmentBlock[];
}

/** A/V script row (commercials). Durations per version; null = cut from that version. */
export interface AVRow {
  id: ID;
  title: string;
  frameId?: ID;
  video: string;
  audio: string;
  durations: Record<string, number | null>;
}

export interface CommentTarget { kind: 'frame' | 'line' | 'scene' | 'beat' | 'slide' | 'board' | 'row'; id: ID }
export interface Comment {
  id: ID;
  target: CommentTarget;
  author: string;
  authorId: string;
  org?: string;
  text: string;
  at: number;
  parentId?: ID;
  resolved?: { by: string; at: number };
  /** Where on a frame the note is pinned, 0..1 */
  pin?: { x: number; y: number };
}

export interface Approval { round: number; who: string; at: number; versionHash: string; scope: 'board' | 'script' | 'treatment' }
export interface Round { number: number; label: string; sentTo: string; status: 'open' | 'approved' | 'changes'; snapshot?: Frame[] }

export interface Mark { id: ID; kind: 'camera' | 'actor'; label: string; x: number; y: number; angle: number; setupId?: ID }
export interface Blocking { set: 'ferry-jetty' | 'room' | 'open'; marks: Mark[]; notes: string[] }

export type ProjectKind = 'feature' | 'series' | 'short' | 'commercial' | 'music video' | 'documentary';
export type PageFormat = 'story' | 'dialogue' | 'screenplay' | 'split' | 'av';
export const FORMAT_OPTIONS: { value: PageFormat; label: string }[] = [
  { value: 'story', label: 'Story' }, { value: 'dialogue', label: 'Dialogue' }, { value: 'screenplay', label: 'Screenplay' }, { value: 'split', label: 'Split page' }, { value: 'av', label: 'A/V' },
];

export interface Project {
  id: ID;
  title: string;
  kind: ProjectKind;
  subtitle: string;
  status: { label: string; tone: 'velvet' | 'plain' | 'success' | 'rev'; rev?: RevisionColor };
  footer: string;
  members: string[]; // avatar initials
  folder?: string;
  cover: string; // sketch preset id
  updatedAt: number;
  draft: string;
  aspect: number;
  format: PageFormat;
  logline: string;
  theme: string;
  structure: string;
  acts: Act[];
  characters: Character[];
  places: Place[];
  beats: Beat[];
  script: ScriptLine[];
  revision: { current: RevisionColor | null; date: string };
  lockedPages: boolean;
  setups: Setup[];
  frames: Frame[];
  look: LookRef[];
  lookNotes: LookNote[];
  palette: Swatch[];
  treatment: { pages: TreatmentPage[]; brand: string[]; client: string; views: string };
  av: { title: string; versions: string[]; targets: Record<string, number>; rows: AVRow[]; wps: number };
  comments: Comment[];
  rounds: Round[];
  approvals: Approval[];
  ai: boolean;
  blocking?: Record<ID, Blocking>;
  sceneMeta?: Record<ID, SceneMeta>;
  episodes?: Episode[];
  schedule?: ShootDay[];
  notes?: string;
  /** Name of the person who made it, for title pages and treatment footers. */
  by?: string;
  /** Supabase user id of the owner, once synced. */
  owner?: string;
}
