import type { VideoKind } from '../../shared/videos';

/**
 * What makes a good short video of each kind: how its words are built, and how its pictures move. Milo's own rules, in
 * few words, because free models follow a short list better than a book.
 */
export const GUIDES: Record<VideoKind, { is: string; words: string; pictures: string }> = {
  explain: {
    is: 'explains how something works, or why',
    words: `- Open with the puzzle or the mistake that the viewer knows from their own life, not with a definition.
- Build one idea on the one before: what you see, why it happens, what follows from it. Each scene answers the question that the last one left open.
- Use one everyday example and stay with it from the first scene to the last.
- End with the one thing the viewer can now do or notice.`,
    pictures: `- One object or model stays on the stage through the whole scene and changes, so that the change itself is the explanation. Do not replace it by another picture for each sentence.
- Show the cause first, then what it does, joined by a movement that the eye can follow: something flows, grows, tips over, gets squeezed.
- Label parts with one or two words right beside them, with a short line. Never a legend.
- Cut away, enlarge or colour the part that is spoken of, and let everything else step back in tone.`,
  },
  product: {
    is: 'shows a product, an app or a service',
    words: `- Open with the moment in which somebody needs it, in one concrete sentence.
- Show what it does by what happens: a hand does one thing, and the result is there. One use for each scene, at most three.
- Name what it is by the second scene. Say what the person gave you, and claim nothing more.
- End with the name and the next step, calmly.`,
    pictures: `- The product is the largest thing in the picture. When the person gave pictures of it, show those, whole and sharp, in a plain frame. Never draw an imitation of a screen that they gave.
- Move as if a camera did: come nearer to the part that is spoken of (a slow scale and shift of the whole stage), and stay there long enough to read.
- Show use by a pointer or a finger that arrives, presses, and is followed by the result within half a second.
- One accent colour, only for what the person should look at.`,
  },
  numbers: {
    is: 'is about numbers, a comparison or a development',
    words: `- Open with the one number that surprises, and what it means for a person.
- Compare with something that people can picture. One comparison for each scene.
- Say where the numbers come from when the person told you, and say so when an example is made up.
- End with what the numbers mean, not with another number.`,
    pictures: `- One chart or one number for each scene, as large as the picture allows. The number of the scene is the biggest thing in it, 180 pixels high or more.
- Bars start at zero, and their lengths are in the true proportion of the numbers: work them out, do not guess them. Values stand at the bars, so there are no axes, grids and legends.
- Let the first bar stand there, then grow the second one beside it, so that the difference happens before the eyes. Numbers count up while their bar grows, and stop together with it.
- All bars in one quiet colour, and the one that matters in the accent colour. Round what does not matter.`,
  },
  story: {
    is: 'tells something that happened, or could happen, to somebody',
    words: `- Open in the middle: a person, a place, and something that is not right.
- Then: what they tried, the moment it turned, what is different now. Each scene has one event in it.
- Concrete things and times instead of feelings that are only named. Short sentences where it gets tense, one long one where it calms down.
- End on a picture or an action, not on a moral.`,
    pictures: `- Think in places: a room, a street, a table by a window, built from a few large plain shapes in three depths: something near, the place itself, something far.
- The person is simple and the same in every scene: the same shape, colours and one thing that marks them. Show them from where the viewer would stand.
- Light and colour tell the mood, and change over the story: cooler and emptier while it goes wrong, warmer and fuller after it turned.
- Depths move at different speeds while the picture drifts slowly to one side. One action of the person is the event of the scene.`,
  },
};

/** How things move, whatever the video is about. */
export const MOTION = `- Decide first what the viewer looks at in each second. Only that moves with force; the rest is still or drifts.
- One thing comes from the place it belongs to: it grows from its foot, slides from behind something, is drawn as a line. Not everything fades in from below.
- What belongs together follows with 0.06 to 0.12 seconds between its parts. What is new waits until the last thing has come to rest.
- Heavy things start and stop slowly, light ones overshoot a little (cubic-bezier(.2,1.4,.4,1)). Nothing moves at an even speed except a drift.
- For lines and paths use pathLength="1" with stroke-dasharray 1 and an animated stroke-dashoffset. For counting numbers use window.draw and font-variant-numeric: tabular-nums.`;
