import test from "node:test";
import assert from "node:assert/strict";
import { onMac } from "../src/platform.ts";

const chrome = (system: string) =>
  `Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36`;
const safariMac =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";

test("Safari, Chrome and Firefox on a Mac are recognised", () => {
  for (const userAgent of [
    safariMac,
    chrome("Macintosh; Intel Mac OS X 10_15_7"),
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0",
  ])
    assert.equal(onMac({ userAgent, maxTouchPoints: 0 }), true, userAgent);
});
test("Windows and Linux computers are not Macs", () => {
  for (const system of ["Windows NT 10.0; Win64; x64", "X11; Linux x86_64"])
    assert.equal(
      onMac({ userAgent: chrome(system), maxTouchPoints: 0 }),
      false,
      system,
    );
});
test("an iPhone is not a Mac, though it says it is like Mac OS X", () => {
  assert.equal(
    onMac({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
      maxTouchPoints: 5,
    }),
    false,
  );
});
test("an iPad is not a Mac, though it sends the same description as one", () => {
  assert.equal(onMac({ userAgent: safariMac, maxTouchPoints: 5 }), false);
});
