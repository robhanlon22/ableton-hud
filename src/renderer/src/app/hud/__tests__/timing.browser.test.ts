import { expect, it } from "vitest";

import { flashDuration } from "../timing";

it.each([
  { isDownbeat: false, isLastBar: false, milliseconds: 150 },
  { isDownbeat: true, isLastBar: false, milliseconds: 230 },
  { isDownbeat: false, isLastBar: true, milliseconds: 230 },
  { isDownbeat: true, isLastBar: true, milliseconds: 320 },
])(
  "flashes for $milliseconds ms with downbeat=$isDownbeat and last bar=$isLastBar",
  ({ isDownbeat, isLastBar, milliseconds }) => {
    // arrange
    const beat = { isDownbeat, isLastBar };

    // act
    const duration = flashDuration(beat);

    // assert
    expect(duration).toBe(milliseconds);
  },
);
