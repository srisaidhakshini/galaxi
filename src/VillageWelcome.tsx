import { useState } from "react";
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
  return (
    <>
      <VillageStage mood={mood} motion={motion} />
      <aside className="village-intro" data-mood={mood}>
        <a className="village-wordmark" href="/">
          <Icon name="city" size={24} /> galaxi
        </a>
        <div className="village-intro-copy">
          <h2>
            A world of ideas
            <br />
            comes to life<span>.</span>
          </h2>
          <p>
            Every Codex chat becomes a cottage, with a small crew that shows you
            what it is doing.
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
          <p>
            <strong>Made on your computer.</strong> Your code stays close to
            home.
          </p>
        </div>
      </aside>
    </>
  );
}
