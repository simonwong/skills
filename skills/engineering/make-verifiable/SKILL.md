---
name: make-verifiable
description: Add a driver that runs an app headless on a seed and a stepped clock from any state, then write the project's check command and verify skill.
disable-model-invocation: true
license: MIT
metadata:
  author: simonwong
  version: "0.1.0"
---

# Make verifiable

Give this app a driver: one script that runs it with no human and no screen, starts it in any state, and prints what happened. The app's behavior stays as it is.

## 1. List the blockers

Read the README and run the app once as a user would. List every rule and core flow, then search the source for what stops a script from checking each one:

| Blocker | Search for |
| --- | --- |
| Time | clock reads, timers, expiry, debounce, backoff, animation |
| Randomness | generated ids, spawning, jitter, shuffles |
| State | a state reached only by long play, many steps, a login, or existing data |
| Output | a result shown only on screen, or stored outside the repo |
| Outside | network, third-party services, hardware |

Done when every rule and core flow has its blockers listed, each with a file and line.

## 2. Build the driver

Write one driver script that loads the app in its own process and removes every listed blocker:

| Blocker | The driver gives |
| --- | --- |
| Time | a fake clock the caller steps |
| Randomness | a seed; one seed replays one run |
| State | a jump to any named state, with its user and data |
| Output | a text or JSON dump of the state and of what the user would see |
| Outside | a local fake the caller can make slow or fail |

Swap the clock, the random source and outside calls inside the driver's process, with what the platform already ships, such as Node's `mock.timers`, Playwright's `page.clock`, or a seeded generator in place of `Math.random`. Edit app code only where the driver cannot swap from outside, and add the smallest seam that works. The app's start command, flags and environment variables stay as they are.

Scripted input goes through the same code path as a user's input. A jump builds its state with the app's own operations, and sets fields directly only for a state no scripted run reaches in seconds. Behavior that breaks a rule goes in the report; fixing it is a separate task.

Done when all four hold, each shown by a command run now:

- The same seed run twice prints identical output.
- One command reaches the state that takes a user the longest to reach, and dumps it.
- A scripted run covering ten minutes of app time finishes in under five seconds.
- Each app file in `git diff --stat` is listed with the blocker that forced its change.

## 3. Write the check

Write one check command on top of the driver. It prints one row per scenario: rule, scenario, observed output, holds or broken. Each rule from step 1 gets three kinds of scenario:

- the plain case;
- the boundary value;
- each input the app accepts while the rule's outcome is still pending, such as pause, restart, quit, a repeat of the same action, or a timer running out.

Done when every rule has a row of each kind and two runs print the same rows.

## 4. Write the verify skill

Write `.agents/skills/verify/SKILL.md` in the project, with a `description` that says to use it before reporting a change to this app as done. It holds, as commands run from the repo root:

- the check command, to run before and after a change, with the instruction to paste the rows that changed;
- how to add a row for a new rule;
- the driver's commands to seed, jump, send input, step the clock and dump state;
- one worked example per core flow.

Add one line to the project's `AGENTS.md` or `CLAUDE.md`, whichever it has, that says to read that file before reporting a change to this app as done. Create `AGENTS.md` when the project has neither.

Done when every command in the file has been run as written.

## 5. Report

Report the check command's table and each changed app file with the blocker that forced it.
