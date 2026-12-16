import { useMemo, useState } from "react";
import "./styles/games.css";
import { ArrowLeft, ArrowRight, BookOpen, Heart, RadioTower, Repeat, Search, Shield, Target } from "lucide-react";

type Choice = { label: string; next: string; hint?: string };
type Scene = { title: string; chapter: string; text: string[]; choices: Choice[] };

const scenes: Record<string, Scene> = {
  crossroads: {
    title: "The road into Ashen Vale",
    chapter: "CHAPTER I · THE LAST LIGHT",
    text: [
      "The rain has stopped, but the old road still shines beneath a colorless sky. Ahead, the village of Greyhaven is silent. No smoke rises from its chimneys.",
      "A weathered sign points toward three places: a watchtower on the ridge, a chapel swallowed by ivy, and the village square. Somewhere beyond them, the valley's missing bell is still ringing."
    ],
    choices: [
      { label: "Search the abandoned watchtower", next: "tower", hint: "A high place with a clear view of the valley." },
      { label: "Enter the overgrown chapel", next: "chapel", hint: "The old stones seem strangely warm." },
      { label: "Go straight to the village square", next: "square", hint: "Footprints lead between the houses." }
    ]
  },
  tower: {
    title: "The watchtower",
    chapter: "CHAPTER I · THE RIDGE",
    text: [
      "The tower door hangs from one hinge. Inside, a brass compass lies beside a torn page. Its needle points underground, not north.",
      "You hear a scrape above you. A hollow-eyed scavenger drops from the stairs, clutching a rusted blade."
    ],
    choices: [
      { label: "Stand your ground and fight", next: "towerFight", hint: "Risk a fight to claim the tower's supplies." },
      { label: "Offer the scavenger your provisions", next: "towerPeace", hint: "Spend a little to avoid bloodshed." }
    ]
  },
  towerFight: {
    title: "A narrow victory",
    chapter: "CHAPTER I · THE RIDGE",
    text: [
      "The fight is quick and desperate. Your shoulder catches the wall, but the scavenger retreats into the rain. You find a small healing tonic beneath the stair."
    ],
    choices: [{ label: "Return to the crossroads", next: "crossroads" }]
  },
  towerPeace: {
    title: "An uneasy bargain",
    chapter: "CHAPTER I · THE RIDGE",
    text: [
      "The scavenger takes your provisions and lowers the blade. Before disappearing, they point to a hidden stair beneath the tower floor. The compass begins to tremble."
    ],
    choices: [{ label: "Return to the crossroads", next: "crossroads" }]
  },
  chapel: {
    title: "The chapel of quiet bells",
    chapter: "CHAPTER I · THE HOLLOW",
    text: [
      "Vines cover the altar, yet a single candle burns without melting. Beneath it rests a silver-bound journal describing a bell buried beneath Greyhaven.",
      "A voice moves through the empty nave: 'The valley remembers what its people bury.'"
    ],
    choices: [
      { label: "Take the journal and follow its map", next: "journal" },
      { label: "Leave the candle undisturbed", next: "crossroads" }
    ]
  },
  journal: {
    title: "A map beneath the dust",
    chapter: "CHAPTER I · THE HOLLOW",
    text: [
      "The journal's map marks a sealed passage beneath the village well. A note in the margin warns that the lock answers to a name, not a key.",
      "You tuck the journal away. Somewhere below the square, stone grinds against stone."
    ],
    choices: [{ label: "Return to the crossroads", next: "crossroads" }]
  },
  square: {
    title: "Greyhaven square",
    chapter: "CHAPTER I · THE VILLAGE",
    text: [
      "The square is empty except for a lantern swinging above the dry well. Fresh footprints circle it, then vanish at the edge of the stones.",
      "A wooden door opens behind you. An old keeper watches from the shadows. 'If you have come for the bell,' she says, 'you must first decide what it is worth.'"
    ],
    choices: [
      { label: "Ask the keeper what happened", next: "keeper" },
      { label: "Climb down into the well", next: "well" }
    ]
  },
  keeper: {
    title: "The keeper's warning",
    chapter: "CHAPTER I · THE VILLAGE",
    text: [
      "'The bell keeps something sleeping,' the keeper whispers. 'Bring it back and the valley will wake. Ring it, and the valley will answer.' She presses a small iron token into your palm."
    ],
    choices: [{ label: "Descend into the well", next: "well" }]
  },
  well: {
    title: "Beneath Greyhaven",
    chapter: "CHAPTER II · BELOW THE STONE",
    text: [
      "The well opens into a buried hall. At its far end stands a sealed gate, marked with three empty circles. The air hums with a sound you feel more than hear.",
      "Your journey has only begun. Beyond this gate lies the first true test of Ashen Vale."
    ],
    choices: [
      { label: "Touch the gate and listen", next: "gate" },
      { label: "Return to the village square", next: "square" }
    ]
  },
  gate: {
    title: "The sleeping gate",
    chapter: "CHAPTER II · BELOW THE STONE",
    text: [
      "A faint light runs through the stone. Three symbols appear, then fade. The gate recognizes that you have found the way, but it will not open yet.",
      "For now, Greyhaven is no longer a mystery. It is a promise."
    ],
    choices: [{ label: "Begin again at the crossroads", next: "crossroads" }]
  }
};

export default function GamesPage() {
  const [query, setQuery] = useState("");
  const [activeGame, setActiveGame] = useState(false);
  const [sceneId, setSceneId] = useState("crossroads");
  const [health, setHealth] = useState(82);
  const [resolve, setResolve] = useState(1);
  const [journal, setJournal] = useState<string[]>([]);
  const scene = scenes[sceneId];
  const visible = useMemo(() => "The Ashen Vale".toLowerCase().includes(query.trim().toLowerCase()), [query]);
  const choose = (choice: Choice) => {
    if (sceneId === "tower" && choice.next === "towerFight") setHealth(value => Math.max(1, value - 18));
    if (sceneId === "tower" && choice.next === "towerPeace") setResolve(value => value + 1);
    if (choice.next === "journal" || choice.next === "keeper" || choice.next === "gate") setJournal(items => items.includes(choice.next) ? items : [...items, choice.next]);
    setSceneId(choice.next);
  };
  const restart = () => { setSceneId("crossroads"); setHealth(82); setResolve(1); setJournal([]); };
  return <main className="catalog-page games-page">
    <header className="catalog-heading games-heading">
      <div><span className="eyebrow">THE LUMEN ARCADE</span><h1>Play</h1><p>Worlds to explore, stories to shape, and adventures to begin.</p></div>
      <span className="games-count">01 EXPERIENCE</span>
    </header>
    {!activeGame ? <>
      <div className="catalog-tools games-tools">
        <label className="catalog-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search play" aria-label="Search play"/></label>
        <span>1 game available</span>
      </div>
      {visible ? <article className="game-feature-card">
        <div className="game-art">
          <div className="game-art-grain"/>
          <div className="game-art-orbit game-art-orbit-one"/>
          <div className="game-art-orbit game-art-orbit-two"/>
          <div className="game-art-copy"><span>AN INTERACTIVE TEXT RPG</span><strong>ASHEN<br/>VALE</strong><small>A LUMEN ORIGINAL ADVENTURE</small></div>
          <div className="game-art-sigil">A</div>
        </div>
        <div className="game-feature-details">
          <div className="game-feature-meta"><span>STORY RPG</span><span>CHOICE-DRIVEN</span><span>SOLO</span></div>
          <h2>The Ashen Vale</h2>
          <p>A forgotten valley. A missing bell. A promise buried beneath the stone. Explore a quiet dark-fantasy world where every choice changes the path ahead.</p>
          <div className="game-feature-facts"><span><BookOpen size={15}/> Narrative adventure</span><span><Target size={15}/> Exploration</span><span><Shield size={15}/> Light combat</span></div>
          <button className="primary-button game-start-button" onClick={() => setActiveGame(true)}>Start adventure <ArrowRight size={16}/></button>
        </div>
      </article> : <div className="games-no-results"><h2>No experiences found</h2><p>Try another search.</p></div>}
    </> : <section className="game-player-shell">
      <div className="game-player-top"><button className="game-back-button" onClick={() => setActiveGame(false)}><ArrowLeft size={15}/> All play</button><button className="game-reset-button" onClick={restart}><Repeat size={14}/> Restart story</button></div>
      <div className="game-player-layout">
        <aside className="game-status-panel">
          <div className="game-status-brand"><span className="game-status-sigil">A</span><div><strong>ASHEN VALE</strong><small>ADVENTURER RECORD</small></div></div>
          <div className="game-stat"><div><span><Heart size={13}/> Vitality</span><strong>{health}/100</strong></div><div className="game-stat-track"><i style={{width: health + "%"}}/></div></div>
          <div className="game-stat"><div><span><Shield size={13}/> Resolve</span><strong>Level {resolve}</strong></div><div className="game-stat-track"><i style={{width: Math.min(100, resolve * 24) + "%"}}/></div></div>
          <div className="game-journal"><span>FIELD JOURNAL</span>{journal.length ? journal.map(item => <p key={item}>{item === "journal" ? "Found the buried bell map" : item === "keeper" ? "Heard the keeper's warning" : "Discovered the sleeping gate"}</p>) : <p>Your discoveries will be recorded here.</p>}</div>
          <div className="game-status-note"><RadioTower size={14}/> Your choices shape the journey.</div>
        </aside>
        <article className="game-story-panel">
          <div className="game-story-header"><span>{scene.chapter}</span><span>THE ASHEN VALE</span></div>
          <div className="game-story-content"><span className="game-story-kicker">A TEXT ADVENTURE</span><h2>{scene.title}</h2>{scene.text.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
          <div className="game-choice-list"><span className="game-choice-label">WHAT WILL YOU DO?</span>{scene.choices.map((choice, index) => <button className="game-choice" key={choice.next} onClick={() => choose(choice)}><span className="game-choice-number">0{index + 1}</span><span><strong>{choice.label}</strong>{choice.hint && <small>{choice.hint}</small>}</span><ArrowRight size={16}/></button>)}</div>
        </article>
      </div>
    </section>}
  </main>;
}
