import { useEffect, useState } from "react";
import { Mark } from "./House";
import { Icon } from "./Icon";
import { VillageStage } from "./VillageStage";
import { moods, type Mood } from "./scene/atmosphere";

/** Match the village to the light outside. */
const moodNow = (hour = new Date().getHours()): Mood =>
  hour < 5 || hour >= 20
    ? "night"
    : hour < 8
      ? "dawn"
      : hour < 17
        ? "day"
        : "dusk";

/** The living village behind the first page anyone sees. */
export function VillageWelcome() {
  const [mood, setMood] = useState<Mood>(() => moodNow());
  const [motion] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // The card follows the light in the village.
  useEffect(() => {
    document.documentElement.dataset.mood = mood;
  }, [mood]);
  return (
    <>
      <VillageStage mood={mood} motion={motion} />
      <aside className="village-intro" data-mood={mood}>
        <a className="village-wordmark" href="/">
          <Mark size={28} /> galaxi
        </a>
        <div className="village-intro-copy">
          <h2>Every Codex chat gets a house</h2>
          <p>
            See which ones have builders at work, then step inside to read what
            changed.
          </p>
        </div>
        <div className="village-intro-foot">
          <div
            className="time-of-day"
            role="group"
            aria-label="Time of day"
            style={{ "--mood": moods.indexOf(mood) } as React.CSSProperties}
          >
            {moods.map((m) => (
              <button
                key={m}
                type="button"
                data-time-of-day={m}
                aria-pressed={mood === m}
                aria-label={m[0].toUpperCase() + m.slice(1)}
                onClick={() => setMood(m)}
              >
                <Icon name={m} size={16} />
              </button>
            ))}
          </div>
        </div>
      </aside>
    </>
  );
}
