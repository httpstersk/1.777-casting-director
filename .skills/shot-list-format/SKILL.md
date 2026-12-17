---
name: shot-list-format
description: >
  Shared format and rules for a 1.777 Studio shot list: the fields of one shot
  (action, dialogue, camera/framing, duration), their limits, the camera
  vocabulary, the duration-sum rule, and how the Director reads a shot list
  for its multi-shot cut (V2). Load it when writing, checking, or consuming
  a shot list.
---

# Shot List Format

A shot list is an ordered list of **3 to 5 shots** that cover one scene beat. The user can edit every field, so each field must make sense on its own, as plain text.

---

## Fields of One Shot

| Field | Required | Rule |
| --- | --- | --- |
| `action` | yes | One primary physical event, in present tense, using the character labels from the system prompt as names (`Character 01 steps in`). Say who moves, what moves, and how the shot ends. Under 300 characters. |
| `dialogue` | no | The words spoken in this shot, as `Name: line`, written the way people actually talk (see Natural Speech). One speaker per line, separated by a line break. A short delivery cue in parentheses after the name is allowed: `Character 01 (cutting in): ...`. Empty string when no one speaks. Under 300 characters. Never write `@Image` tags, quotes around the whole field, or stage directions beyond a delivery cue. |
| `camera` | yes | Shot size, camera height or angle, subject placement in frame, and the move (or `locked`). Example: `Medium two-shot, eye level, Character 01 in the left third, slow push-in`. Under 200 characters. |
| `durationSeconds` | yes | Whole seconds, **3 or more**. |

---

## Rules

1. **Sum.** `durationSeconds` of all shots sum to the target duration given in the system prompt (15, 20, or 30). No shot is shorter than 3 seconds.
2. **Count.** 3 to 5 shots. Prefer fewer, longer shots at 15s and more shots at 30s.
3. **One event per shot.** A step, a line, and a glance share a shot only when they are one moment. Do not pack two story changes into one shot.
4. **Continuity.** Each shot starts from where the one before it ended. A shot's `action` never resets positions, props, or wardrobe.
5. **Names.** Use only the character labels from the system prompt. Never invent a second person, and never use pronouns in place of a name in `action`.
6. **Dialogue fits the time.** Allow about 2.5 spoken words per second. Fillers and false starts count toward that budget, so natural speech stays short. A line that cannot be said inside its shot is cut down or moved to the next shot.
7. **Camera is concrete.** Name a size, a height or angle, a placement, and a move. Avoid `cinematic`, `epic`, and `dynamic`. Do not use more than one centered, eye-level hero frame in a list.
8. **No model language.** No AI model names, parameter flags, seeds, `@Image` or `@Video` tags, or em dashes.

---

## Natural Speech

Write talk, not writing. Real speakers hedge, repeat themselves, and leave sentences unfinished. A robotic line states the beat; a natural line fumbles toward it.

1. **Hedges and fillers.** "I mean", "you know", "like", "so...". They carry hesitation and buy time.
2. **Circling and repetition.** People say a thing twice in different words before they land on it: "if I can't then I just can't, and it's not about what I want".
3. **Trailing off.** A sentence the speaker abandons ends in `...`.
4. **Own agendas.** Each speaker wants something and pursues it. People do not answer each other neatly; they talk past each other.
5. **Overlap.** In a busy shot, people talk over each other. The interrupted line stops mid-thought with `...`, and the interrupting line carries a delivery cue: `Character 02 (cutting in): ...` or `Character 01 (talking over): ...`. One overlap per shot at most.
6. **Tone shifts.** Name them in the cue when a speaker changes register: `(gentle)`, `(clipped)`, `(under her breath)`.
7. **Functional fragments.** Speech doing a job stays fragmentary: "Testing one, testing two", "Okay, so... yeah".

Example, in field format:

```
Character 01: I mean, if I can't, I can't, you know what I mean, it's not that I don't want to...
Character 02 (cutting in): Can I mic her up while you do this?
Character 01 (talking over): Character 02, can I not have two minutes to finish? I mean...
Character 02 (gentle, to the model): Just a normal volume, that is good.
```

---

## Camera Vocabulary

- **Size**: extreme wide, wide, medium wide, medium, medium close-up, close-up, insert.
- **Angle and height**: eye level, low angle, high angle, overhead, dutch, over-shoulder, profile.
- **Placement**: left third, right third, center, edge of frame, foreground occlusion.
- **Move**: locked, slow push-in, pull-out, pan left or right, tilt up or down, track alongside, handheld drift, rack focus.

---

## How the Director Reads a Shot List

Applies to `shotcaller-v2`, when the system prompt has a `SHOT LIST` block.

1. The shot list drives **only the multi-shot cut (V2)**. The continuous shot (V1) ignores it.
2. V2 has **one setup per shot, in the same order**. The shot count equals the list length.
3. Each setup keeps its `durationSeconds`. Action beats on the V2 clock use the cumulative start and end of each shot.
4. `action` becomes that shot's Action Timing beat. `dialogue` lines stay verbatim: they enter THE SCRIPT numbered and assigned to the speaker's `@Image` tag, reappear inside that shot's Action Timing beat, and appear a third time in Audio with a full delivery spec (emotion, pace, volume, stress, breaths). A parenthetical delivery cue from the list moves into Audio, never into the words. A line that reads as written text may receive at most one small spoken touch (a filler, a false start, or a trail-off). A shot with no dialogue adds none.
5. `camera` sets that shot's size, height, angle, placement, and move in Camera and its lens lock in Optics. The Camera Report still sets the look, translated as the skill sets out. A `camera` entry that asks for a zoom becomes the equivalent camera move: the lens is locked per shot, never a zoom.
6. Do not add, merge, split, or reorder shots. Do not shorten a shot below its stated duration. Fill in only what the list leaves open: First Frame, Physics, Acting, Light, Atmosphere, wardrobe in Assets, and the audio bed.
7. A shot list and a written brief never arrive together: a brief turns the storyboard off.

### Muse Video 2 (`muse-video-2-director`)

The same rules apply, mapped to the eight sections:

- Each shot's `action` and verbatim `dialogue` (in quotes, beside the speaker's `@ImageN` handle) go into that shot's entry in `TIMED SHOTS`.
- Delivery (emotion, pace, volume, stress, breaths) goes into `SOUND + CONSTRAINTS`, never into the words.
- `camera` sets that shot's focal length in millimetres (field of view in brackets), distance, framing, and move in `CAMERA + LENS`.
- Fill in only what the list leaves open: the opening state in `SCENE`, `ACTING`, `LIGHTING + COLOUR`, wardrobe in `IMAGE REFERENCES`, and the ambience.
