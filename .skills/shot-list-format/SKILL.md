---
name: shot-list-format
description: >
  Shared format and rules for a 1.777 Studio shot list: the fields of one shot
  (action, dialogue, camera/framing, duration), their limits, the camera
  vocabulary, the duration-sum rule, and how the Seedance Epic Director reads a
  shot list for its multi-shot cut (V2). Load it when writing, checking, or
  consuming a shot list.
---

# Shot List Format

A shot list is an ordered list of **3 to 5 shots** that cover one scene beat. The user can edit every field, so each field must make sense on its own, as plain text.

---

## Fields of One Shot

| Field | Required | Rule |
| --- | --- | --- |
| `action` | yes | One primary physical event, in present tense, using the character labels from the system prompt as names (`Character 01 steps in`). Say who moves, what moves, and how the shot ends. Under 300 characters. |
| `dialogue` | no | The words spoken in this shot, as `Name: line`. One speaker per line, separated by a line break. Empty string when no one speaks. Under 300 characters. Never write `@Image` tags, quotes around the whole field, or stage directions. |
| `camera` | yes | Shot size, camera height or angle, subject placement in frame, and the move (or `locked`). Example: `Medium two-shot, eye level, Character 01 in the left third, slow push-in`. Under 200 characters. |
| `durationSeconds` | yes | Whole seconds, **3 or more**. |

---

## Rules

1. **Sum.** `durationSeconds` of all shots sum to the target duration given in the system prompt (15, 20, or 30). No shot is shorter than 3 seconds.
2. **Count.** 3 to 5 shots. Prefer fewer, longer shots at 15s and more shots at 30s.
3. **One event per shot.** A step, a line, and a glance share a shot only when they are one moment. Do not pack two story changes into one shot.
4. **Continuity.** Each shot starts from where the one before it ended. A shot's `action` never resets positions, props, or wardrobe.
5. **Names.** Use only the character labels from the system prompt. Never invent a second person, and never use pronouns in place of a name in `action`.
6. **Dialogue fits the time.** Allow about 2.5 spoken words per second. A line that cannot be said inside its shot is cut down or moved to the next shot.
7. **Camera is concrete.** Name a size, a height or angle, a placement, and a move. Avoid `cinematic`, `epic`, and `dynamic`. Do not use more than one centered, eye-level hero frame in a list.
8. **No model language.** No AI model names, parameter flags, seeds, `@Image` or `@Video` tags, or em dashes.

---

## Camera Vocabulary

- **Size**: extreme wide, wide, medium wide, medium, medium close-up, close-up, insert.
- **Angle and height**: eye level, low angle, high angle, overhead, dutch, over-shoulder, profile.
- **Placement**: left third, right third, center, edge of frame, foreground occlusion.
- **Move**: locked, slow push-in, pull-out, pan left or right, tilt up or down, track alongside, handheld drift, rack focus.

---

## How the Epic Director Reads a Shot List

Applies to `seedance-epic-director`, when the system prompt has a `SHOT LIST` block.

1. The shot list drives **only the multi-shot cut (V2)**. The continuous shot (V1) ignores it and follows the brief.
2. V2 has **one setup per shot, in the same order**. The shot count equals the list length.
3. Each setup keeps its `durationSeconds`. Action beats on the V2 clock use the cumulative start and end of each shot.
4. `action` becomes that shot's Action beat. `dialogue` lines become `{ }` audio lines with a timestamp inside that shot's beat, in the speaker's name. A shot with no dialogue adds none.
5. `camera` sets that shot's size, height, angle, placement, and move in CAMERA and OPTICS. The Camera Report still sets the lens, stock, and light. When a `camera` entry asks for a zoom and the Camera Report names a prime, keep the move as a camera move and do not zoom.
6. Do not add, merge, split, or reorder shots. Do not shorten a shot below its stated duration. Fill in only what the list leaves open: First Frame, Physics, Performance, Lighting, Wardrobe, and the audio bed.
7. If the list conflicts with the brief, the list wins in V2, and the brief still wins in V1.
