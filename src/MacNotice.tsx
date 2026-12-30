import { useState } from "react";
import { doorColour, wallColour } from "./houses";
import { VillageWelcome } from "./VillageWelcome";

/** A cottage still going up: walls half laid, roof half tiled, nobody home. */
function UnfinishedHouse() {
  return (
    <svg viewBox="0 0 132 100" width="132" height="100" aria-hidden="true">
      <path d="M12 68h26v20H12zM58 76h26v12H58z" fill={wallColour(0)} />
      <path
        d="M13.500 48v40M82.500 48v40M12 50h72M48 20v30M48 34 30 50M48 34l18 16M38 50v38M58 50v38"
        stroke="#6f4e37"
        strokeWidth="3"
        fill="none"
      />
      <path d="M12 88h72v10H12z" fill="#b5a78f" />
      <path
        d="M12 93h72M24 88v5M40 93v5M62 88v5M76 93v5M30 93v5M18 93v5"
        stroke="#968973"
        strokeWidth="1"
      />
      <path
        d="M4 50.500 48 14.500l44 36"
        stroke="#6f4e37"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M4 50.500 34 26"
        stroke="#9c4a32"
        strokeWidth="8.500"
        strokeLinecap="round"
      />
      <path
        d="M4 49.300 34 24.800"
        stroke="#c0694a"
        strokeWidth="6"
        strokeDasharray="5.200 1"
      />
      <path
        d="M88 98 70 34M97 98 79 34M86.300 92h9M83.500 82h9M80.700 72h9M77.900 62h9M75 52h9M72.200 42h9"
        stroke="#a8752f"
        strokeWidth="2.400"
        strokeLinecap="round"
      />
      <path d="M104 94h26v4h-26zM107 89h22v4h-22z" fill="#a8752f" />
      <path d="M110 84h16v4h-16z" fill={doorColour(0)} />
    </svg>
  );
}

/** The first page on a Mac, in place of a download that would not open. */
export function MacNotice() {
  const [copy, setCopy] = useState<"ready" | "copied" | "blocked">("ready");
  const address = window.location.origin;
  return (
    <main className="companion-gate village-gate">
      <VillageWelcome />
      <section className="companion-card" aria-labelledby="mac-title">
        <UnfinishedHouse />
        <h1 id="mac-title">Galaxi isn’t on Mac yet</h1>
        <p>
          Galaxi needs its own app to read your Codex chats, and that app only
          runs on Windows for now. There’s nothing to download or open on this
          Mac.
        </p>
        <p>
          Have a PC with 64-bit Windows 10 or 11? Open this page there to get
          started.
        </p>
        <button
          type="button"
          className="primary connect-submit"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(address);
              setCopy("copied");
            } catch {
              setCopy("blocked");
            }
          }}
        >
          {copy === "copied" ? "Copied" : "Copy link for your PC"}
        </button>
        {copy === "blocked" && (
          <p role="status">
            Your browser blocked copying. The address is <code>{address}</code>
          </p>
        )}
      </section>
    </main>
  );
}
