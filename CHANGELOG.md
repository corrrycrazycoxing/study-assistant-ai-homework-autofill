# Changelog

## 3.1.0 — 2026-12-22

### Added
- Export a diagnostic report from the side panel, Settings, or the assignment Controls menu. Review and edit the exact report before downloading.
- Include detected controls, visible graph structure, workflow stages, and selected settings. Question text, visible feedback, and the latest prepared answer preview are opt-in.

### Verification
- Repository regressions and extension ZIP checks cover the export. Diagnostic capture was tested with synthetic questions and simulated Chrome frames.

## 3.0.1 — 2026-12-12

### Fixed
- Complete mixed MindTap questions containing line tools, equilibrium points and a separate curve-shift graph; verify every graph placement before continuing.
- Recognize AD/AS and standalone AD answer graphs, shift both curves when required, and align natural-output answers to fixed LRAS.
- Read named reference points and segmented time-series charts; preserve static money-market curves and handle rounded axis labels.
- Keep question-level recovery active across native page transitions and avoid blocking the question skip controls with an assignment review dialog.

### Verification
- Full repository regression, syntax, deterministic build and installable ZIP checks passed.
- Local production-adapter browser replay covers complete mixed graph entry, missing graph rejection and reverted-placement protection without grading or submission.
- Full live post-update coverage of every graph variant is not claimed.

## 3.0.0 — 2026-12-02

### Added
- Unified Canvas course inventory and upcoming-work agenda with due-today, due-this-week and custom date-range run filters.
- Directly added publisher courses, proactive assignment scans and opt-in experimental Canvas-to-publisher workflows, including linked syllabuses and Google Docs.
- Draggable shared panels with saved corner positions, compact Controls, course progress and persistent run review.
- MindTap question-type discovery, saved question/part receipts, manual question skipping and an optional skip-and-continue setting.
- More MindTap graph, curve, checkbox, numeric-table and multistep controls, with retained-placement checks before grading.
- Optional MindTap course assignment submission after verified completeness; Canvas quiz submission remains separately configurable.
- Local full-course rehearsals and question-type fixtures; launch/countdown and completion animations.

### Fixed
- Prevent passive Canvas inventory polling and stale publisher workflows from starting scans or redirecting the dashboard.
- Recover skipped assignments for explicit retries, preserve native first-question handoffs, and stop refreshes from restarting old runs.
- Fix Pearson AI request serialization, question recovery, native save/return and durable course-run reporting.
- Track MindTap graph geometry through iframe scrolling, release interrupted drags, and bind separate market instructions to their own graphs.
- Accept explicit none-applies checkbox answers and save unresolved question issues without falsely completing or submitting their assignment.
- Show a single course reconnect notice after extension reloads and remove disconnected duplicate controls.
- Clean up only owned publisher/notebook tabs and return to the initiating Canvas tab after scans.
- Improve Connect journal/worksheet/requirement traversal, SmartBook results and supported question-type discovery.

### Verification
- Full repository regression, syntax, deterministic build and ZIP allowlist checks passed.
- Local browser rehearsals cover question skipping, checkbox-none answers, independent market shifts and graph scrolling. Native MindTap point placement was verified without grading or submission.
- Full live completion across every publisher, experimental workflow and question type is not claimed. Review unsupported questions and saved issues in the native site.

## 2.9.0 — 2026-11-17

### Added
- Canvas course inventory, course and assignment type filtering, **Only past-due assignments**, and **Retry saved issues**.
- Classic Canvas quiz submission after completeness checks and independent platform and mode switches.
- SmartBook ordering support using the question's keyboard controls.

### Fixed
- Find missing Classic quizzes without a rendered assignment link and distinguish an automatic missing zero from a submitted quiz.
- Refresh outdated reading lists, preserve formatted syllabus links, and recover saved issues when a unique title match becomes available.
- Close idle NotebookLM tabs used by submitted quizzes and support optional cleanup of eligible extension-created notebooks.
- Respect the Canvas quiz clock while pacing and read due dates separately from availability.

### Verification
- Repository regression and ZIP checks passed. Live end-to-end verification of the new flows remains pending.

Versions listed here describe source changes. A version is downloadable as a GitHub release only after its tag, release notes and package have been published.

## 2.8.1 — November 3, 2026

### Changed
- Canvas Course Auto starts collapsed on the page and in the Chrome side panel. Status, progress, and Stop stay visible while collapsed.
- The first-open warning and walkthrough require acknowledgement before Start. Both panels share the acknowledgement.
- Update README instructions for shared controls, platform workflows, Canvas Course Auto, and NotebookLM. Document panel design requirements for contributors.

### Verification
- Repository regressions and package checks passed. Live Canvas rendering is pending.

## 2.8.0 — November 3, 2026

### Added
- Choose Canvas courses from the dashboard or course list and queue eligible McGraw homework with options for started and overdue assignments.
- Load a Canvas quiz reading before starting, prepare matching sources in NotebookLM, and split long quizzes into batches that fit the chat input.
- Use consistent assignment controls and progress across supported platforms. Course review reports link to known assignments.

### Fixed
- Improve handling of SmartBook matching cards, Connect journals, Pearson linked references, and MindTap graphs and question transitions.

### Verification
- Repository regressions and ZIP validation passed. SmartBook selectors were checked on the live page. Automatic drops still need live verification.

## 2.7.4 — October 20, 2026

### Changed
- Pearson Course Auto offers queue-specific speed, optional started homework, assignment/question progress, Stop Course Auto, and a saved end-of-course issues report. Existing answers remain protected; final submission stays manual.
- Reconnect idle disconnected chatbot tabs before sending a question, preserving drafts and running responses, with a bounded retry and “Tab reloading…” progress.
- Add MindTap Aplia assignment question traversal and transition recovery; leave final assignment review/submission manual.

### Fixed
- Click Pearson’s native Save before returning to the captured course list. Require a Save click receipt, recover lost replies, and reject unsaved tab closure as completion.
- Start Auto after opening a verified Pearson assignment, handle fractional and late-penalty scores, accept accessible math/dropdown labels, and keep pace controls clear of native buttons.
- Bank unsupported Pearson questions and continue, handle the unchecked-answer warning only for a recorded skip, and retry confirmed wrong answers with bounded Similar Question attempts.
- Distinguish Connect videos from question images, allow self-contained text questions without picture capture, stabilize video question identity, and continue through information pages.
- Recognize Connect’s full-page Check my work feedback before returning to the question and continuing.
- Accept NotebookLM's inline numbered source citations as well as citation chips, and use a complete response directly when it matches the active question's validated answer schema, avoiding an extra chatbot formatting round. Retain formatting fallback for other responses. Confirm a notebook prompt was actually sent and retry through its form/keyboard when the send click leaves it as an unsent draft.
- Match a completed NotebookLM response by its unique request ID rather than exact rendered prompt text, so UI-normalized quotes or whitespace do not leave the Canvas run waiting after the answer appears.
- Match NotebookLM send confirmation by request ID, wait for delayed UI acknowledgement before retrying, and distinguish a busy notebook or unsent draft from an unavailable connection so users are not told to reload a working notebook.
- Explain when Pearson answer fields cannot be determined from missing source data instead of showing the generic invalid-value error. Affected fields are marked **Needs source data**, and no answers are entered.
- Identify the exact Pearson field when the AI returns an unsupported value.
- Require acknowledgement of the Pearson Course Mode review warning before starting.
- Reload the Pearson course or assignment-list tab after updating so Course Mode is injected into an already-open course page.
- Re-show the current first-use setup notice after updating.

### Verification
- Full `scripts/check.cjs` regression suite and `git diff --check` pass; the installable ZIP is checked against the manifest allowlist.
- Native Chrome observation confirmed Pearson automatically starting, answering the last homework through its final question, returning to the course list and showing the end report. Gradebook showed 35/35 (100%) for that homework and Course Auto showed 8 of 8 processed.
- Known limitation: the Pearson report can include already-correct questions as “No editable answer fields” entries; processed does not mean every assignment was answered. Connect, MindTap, and recovery changes have regression coverage; full live completion across all supported platforms is not claimed.

## 2.7.3 — October 6, 2026

### Fixed
- Detect MindTap outlines and activity controls in open component roots, and update Course Mode visibility as its single-page app moves between the outline and solo assignments.
- Accept case variations in MindTap's "Not started" status and show filter counts when an outline scan finds activities but no eligible assignments.
- Mount MindTap pace choices at the top-level page instead of inside its offset Aplia frame; display separate pace cards on a transparent strip.
- Resume a recent saved Auto run after MindTap refreshes during the Grade It Now or next-question transition; stop other refreshes for manual review.
- Recognize blank percent-suffix numeric fields and resolve merged multi-row table headings for Aplia field labels.

### Changed
- Keep in-progress MindTap assignments excluded by default; an explicit checkbox and confirmation are required to include them.
- Show the updated first-use setup again to existing users by advancing its acknowledgement version.
- Add the repository's MAJOR.MINOR.PATCH release policy and make the GitHub release title omit the tag's `v` prefix.

### Verification
- `node tests/universal-pacing.cjs`, `node tests/mindtap-course.cjs`, `node tests/mindtap-fields.cjs`, `node scripts/check.cjs`, and `git diff --check` pass. The updated top-frame bar and refresh resume still need a live Chrome reload/check; do not publish before that verification.

## 2.7.2 — October 6, 2026

- Add an always-visible **How to update** action in the panel so the unpacked-install instructions are available even when no newer version is detected.
- Make the panel’s **Refresh** button bypass the six-hour release-status cache and check GitHub immediately.
- Add regression coverage for both updater-help access and forced release checks.

## 2.7.1 — October 6, 2026

- Hide MindTap Course Mode during a solo assignment. Keep its card collapsed by default on the course activity list and show it again at course-level review checkpoints.
- Report clearly when a MindTap page is an individual assignment instead of reporting a false “no eligible assignments” result.
- Update version labels, install instructions, Help and walkthrough. Show a prominent warning in the opened Course Mode panel to verify results and completion in MindTap.
- Add tests for course-outline detection and hidden assignment-page UI.
- Live course-queue behavior still needs an untouched eligible assignment for end-to-end verification.

## 2.7.0 — October 6, 2026

- Add MindTap Course Mode to the Cengage course outline. Apply It grade-counting assessments are selected by default; optional checkboxes add Study It, Learn It and Other section assessments.
- Open only visible assessment activities explicitly marked Not started. Exclude reading/media, quizzes, tests, exams and unclear or in-progress work.
- After an assignment’s question flow, stop for review and require the user to submit in MindTap before continuing. End-of-run review lists skipped work and offers a direct reopen action.
- Share Instant Auto, Timed Auto, Human pace and working-speed preferences across supported platforms while keeping platform-specific pause and notebook settings separate.
- Add a MindTap course-outline mock and scanner/queue regression tests. Live outline markup was read-only checked; the open course had no eligible Apply It assignment, so a live end-to-end run was not performed.

## 2.6.0 — October 5, 2026

- Add Pearson Course Mode for homework and lessons in assignment-list order. Read each visible score and open only confirmed 0%, unstarted items through Start or the first question link Pearson provides; keep scored, resumed, unclear, test and exam items unopened and report them.
- In full course mode, continue past unsupported questions only when Pearson exposes a safe Next control, record skipped work for the end-of-run manual review, save through Pearson between assignments, and leave final Submit manual.
- Allow question automation to continue when required media is separate from the questions. Track media status independently and show a final review item linked to the exact assignment, with a reminder to verify Pearson's status.
- Capture supported linked Pearson tables and printouts into the AI question context; if a required source is unavailable or cannot be safely read, avoid guessing and leave the question for review.
- Handle Pearson questions that reveal more answer fields after a selection, and keep Auto attached to the same question when Pearson re-renders its math editor.
- Add installed-version and latest-release status to the side panel, with a link to GitHub Releases.
- Pin the course launcher to the top-level Pearson viewport, collapsed by default, and update Help and the walkthrough.
- Add a local Pearson-style course mock and end-to-end queue/DOM-double tests. Synthetic checks cover eligibility, Start/question entry, unsupported linked material, pending-media reporting, Save, next assignment and the final review dialog. Live Pearson course automation remains unverified.

## 2.5.13 — October 4, 2026

- Pearson Auto recognizes the “Nice work!” result dialog and uses its Next question button to continue. If that button is missing, Auto stops for review.
- New installations leave Pause after fill off by default; existing saved preferences remain unchanged.
- Course-wide Go automation remains a separate release-level feature and appears here in 2.6.0.

## 2.5.12 — October 3, 2026

- Load Pearson MyLab custom dropdown choices through the page's Dojo widget before opening and selecting the exact visible option. The prior click-only approach left the menu empty and stopped Auto.
- Verify the chosen text in the visible Pearson field and stop before checking if the choice does not match.
- Verified the load-and-select sequence on all three dropdowns of the reported live confidence-interval question without pressing Check answer; added a bridge regression test. Other live layouts and full AI-to-grade automation remain unverified.

## 2.5.11 — October 3, 2026

- Renamed the GitHub repository to `study-assistant-ai-homework-autofill` and updated project links, the local Git remote, updater and release tooling. Extension behavior is unchanged.

## 2.5.10 — October 3, 2026

- Put recent updates at the top of the GitHub README and link directly to the full changelog and releases.
- Move older feature notes to an archive and correct stale mode and verification wording in the main README. Extension behavior is unchanged.

## 2.5.9 — October 3, 2026

- Pearson custom dropdowns now match their visible menu labels, including menus with hidden arrow text. This fixes the reported “dropdown did not open” stop on the confidence-interval question.
- The small on-page assistant highlights attention and opens the side panel for recovery.
- Clicking an AI tab marked “Reload this tab” briefly shows that tab, reloads it, then returns to the original page unless the user switches tabs.
- The walkthrough highlights one mode card with a shorter explanation so the guide no longer obscures the mode list.

## 2.5.8 — October 3, 2026

- Removed publication and cross-chat maintenance sections from the public README and built-in guide.
- Kept development handoff and publication notes in their dedicated files.

## 2.5.7 — October 3, 2026

- Guided Answers asks AI for an answer and explanation while leaving entry and navigation to the user.
- Shorten the on-page assistant and move mode controls to the side panel, with an Open side panel button.
- Streamline the first-use walkthrough and make its initial prompt clearly request setup.
- Package releases as a single ready-to-load folder inside the ZIP.

## 2.5.6 — October 3, 2026

- Added an optional local helper to update a Load unpacked installation from the latest GitHub release in place. Chrome still needs a manual Reload.
- Added offline validation tests for the updater and documented the update command.
- Fixed Canvas Classic Quiz autosave verification so it cannot switch a selected radio answer; refreshed the browser fixture's change-event behavior.

## 2.5.5 — October 3, 2026

- Ignore graded Pearson answer widgets when checking whether active controls were captured, allowing later-part dropdowns to be read.
- Let the full assistant panel scroll together instead of pinning the entire control deck.
- Replace on-page pace and speed dropdowns with compact selectable cards across the shared platform controls.
- Give Human pace a distinct person-and-book icon in settings, setup and help.

## 2.5.4 — October 2, 2026

- Make AI homework autofill explicit in the extension name, description and repository overview.
- Keep supported-site claims precise and preserve manual final submission.

## 2.5.3 — October 2, 2026

- Put a direct ZIP download and four-step Chrome installation guide at the top of the repository README.
- Keep version labels and the installable archive in sync.

## 2.5.2 — October 2, 2026

- Correct version badges and four-mode walkthrough copy.
- Bring regression tests into the repository and add reproducible packaging/tagged releases.
- Record remaining work in HANDOFF.md for cross-chat continuity.

## 2.5.1 — October 2, 2026

- Add privacy and terms pages, support/deletion instructions and a publication checklist.
- Add GitHub release links and instructions for subscribing to release notifications.
- Show the version of a downloaded Chrome update in the side panel using Chrome's update event.
- Keep active runs under user control; the update notice does not reload the extension automatically.

## 2.5.0 — October 2, 2026

- Add question-specific AI study-time estimates and selectable pace profiles.
- Add pace choices to the small assignment popup.
- Improve Pearson dropdown discovery, answer previews, part labels and supported check/advance controls.
- Complete background AI response detection on page changes, with cancellation cleanup.
- Strengthen response validation and document privacy and compatibility limits.

See README.md and VERIFICATION.md for the supported layouts and tested scope. These entries do not promise compatibility with every live assignment.
