// Generated from the production SmartBook adapter. Do not edit.
(()=>{const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function normalizeChoiceText(text) {
  if (typeof text !== "string") return "";

  return text
    .replace(/\u00a0/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.$/, "");
}

function stripWrappingQuotes(text) {
  if (typeof text !== "string") return "";

  const trimmed = text.trim();
  if (trimmed.length < 2) return trimmed;

  const firstChar = trimmed[0];
  const lastChar = trimmed[trimmed.length - 1];
  if (firstChar !== lastChar || !/["'`]/.test(firstChar)) {
    return trimmed;
  }

  return trimmed.slice(1, -1).trim();
}

function isAnswerMatch(choiceText, answerText) {
  if (!choiceText || answerText === null || answerText === undefined) {
    return false;
  }

  const choice = String(choiceText).trim();
  const answer = String(answerText).trim();
  if (!choice || !answer) return false;

  if (choice === answer) return true;

  const choiceWithoutPeriod = choice.replace(/\.$/, "");
  const answerWithoutPeriod = answer.replace(/\.$/, "");
  if (choiceWithoutPeriod === answerWithoutPeriod) return true;

  if (choice === answer + ".") return true;

  const normalizedChoice = normalizeChoiceText(choice);
  const normalizedAnswer = normalizeChoiceText(answer);
  if (normalizedChoice === normalizedAnswer) return true;

  return (
    normalizeChoiceText(stripWrappingQuotes(choice)) ===
    normalizeChoiceText(stripWrappingQuotes(answer))
  );
}

function tryParseAnswerArrayString(value) {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!(trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    return null;
  }

  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

function dedupeAnswers(answers) {
  const seen = new Set();
  const deduped = [];

  answers.forEach((answer) => {
    const normalized = normalizeChoiceText(answer).toLowerCase();
    if (!normalized || seen.has(normalized)) {
      return;
    }
    seen.add(normalized);
    deduped.push(answer);
  });

  return deduped;
}

function getOrderingItems(container) {
  return Array.from(container.querySelectorAll('.sortable-component .responses-container .choice-item[id^="choices:"]'));
}

async function applyOrderingAnswer(container, rawAnswer, isCurrent) {
  const initial = getOrderingItems(container);
  const component = container.querySelector('.sortable-component');
  const labels = initial.map(getMatchingChoiceText);
  const normalized = labels.map(text => normalizeChoiceText(text).toLowerCase());
  if (!component || initial.length < 2 || !Array.isArray(rawAnswer) || rawAnswer.length !== initial.length ||
      new Set(initial.map(item => item.id)).size !== initial.length ||
      normalized.some(text => !text) || new Set(normalized).size !== initial.length) return false;
  const desired = rawAnswer.map(answer => typeof answer === 'string' ? normalized.indexOf(normalizeChoiceText(answer).toLowerCase()) : -1);
  if (desired.some(index => index < 0) || new Set(desired).size !== initial.length) return false;
  const ids = initial.map(item => item.id);
  const wanted = desired.map(index => ids[index]);
  const valid = () => isCurrent() && container.isConnected && container.querySelector('.sortable-component') === component &&
    getOrderingItems(container).length === ids.length && getOrderingItems(container).every(item => ids.includes(item.id) &&
      getMatchingChoiceText(item) === labels[ids.indexOf(item.id)]);
  const read = () => getOrderingItems(container).map(item => item.id);
  const find = id => getOrderingItems(container).find(item => item.id === id);
  async function key(id, name, code, keyCode) {
    if (!valid()) return false;
    const item = find(id);
    if (!item || item.getAttribute('aria-disabled') === 'true') return false;
    item.focus();
    for (const type of ['keydown', 'keyup']) {
      if (!valid()) return false;
      find(id).dispatchEvent(new KeyboardEvent(type, {key:name,code,keyCode,which:keyCode,bubbles:true,cancelable:true,composed:true}));
    }
    await delay(100);
    return valid();
  }
  let picked = null;
  try {
    for (const [target, id] of wanted.entries()) {
      if (!valid()) return false;
      if (read()[target] === id) continue;
      picked = id;
      if (!await key(id, ' ', 'Space', 32)) return false;
      // Some SmartBook renderers retain the card in its original DOM slot
      // while arrows move the keyboard drop target. Verify after Space drops,
      // rather than treating an unchanged intermediate DOM as a rejected move.
      const highlighted = container.querySelector('.sortable-component .responses-container .choice-item.droppableContainer--keyboard-target');
      const highlightedIndex = highlighted ? read().indexOf(highlighted.id) : -1;
      const from = highlightedIndex >= 0 ? highlightedIndex : read().indexOf(id);
      const up = from > target;
      for (let move = 0; move < Math.abs(from - target); move++) {
        if (!await key(id, up ? 'ArrowUp' : 'ArrowDown', up ? 'ArrowUp' : 'ArrowDown', up ? 38 : 40)) return false;
      }
      if (!await key(id, ' ', 'Space', 32)) return false;
      picked = null;
      if (read().slice(0, target + 1).some((value, index) => value !== wanted[index])) return false;
    }
    await delay(150);
    return valid() && read().every((id, index) => id === wanted[index]);
  } finally {
    if (picked && valid()) await key(picked, 'Escape', 'Escape', 27);
  }
}

function getMatchingComponent(container) {
  if (!container) return null;
  return container.querySelector(".matching-component");
}

const MATCHING_CARD_SELECTOR = ".draggableItem[data-item-key]";
const MATCHING_LEGACY_CHOICE_SELECTOR =
  '.choice-item-wrapper:not(.-placeholder)[id^="choices:"], .choice-item-wrapper:not(.-placeholder)[id^="response:"]';
const MATCHING_DROP_ZONE_SELECTOR =
  '.match-single-response-wrapper .droppableContainer[data-drop-target-for-element="true"]';

function getMatchingRows(container) {
  const matchingComponent = getMatchingComponent(container);
  if (!matchingComponent) return [];

  return Array.from(
    matchingComponent.querySelectorAll(".responses-container .match-row")
  );
}

function getMatchingPromptText(matchRow) {
  if (!matchRow) return "";
  const promptContent =
    matchRow.querySelector(".match-prompt .content") ||
    matchRow.querySelector(".match-prompt");
  const rawText = promptContent ? promptContent.textContent : "";
  return normalizeChoiceText(rawText || "");
}

function getMatchingChoiceText(choiceItem) {
  if (!choiceItem) return "";

  const contentEl =
    choiceItem.querySelector(".content") || choiceItem.querySelector("p");
  const rawText = contentEl ? contentEl.textContent : choiceItem.textContent;
  return normalizeChoiceText(rawText || "");
}

function getMatchingChoiceItems(container) {
  const matchingComponent = getMatchingComponent(container);
  if (!matchingComponent) return [];

  const cards = matchingComponent.querySelectorAll(MATCHING_CARD_SELECTOR);
  return Array.from(cards.length ? cards : matchingComponent.querySelectorAll(MATCHING_LEGACY_CHOICE_SELECTOR));
}

function getMatchingRowChoiceItem(matchRow) {
  const response = matchRow?.querySelector(".match-single-response-wrapper");
  return response?.querySelector(MATCHING_CARD_SELECTOR) ||
    response?.querySelector(MATCHING_LEGACY_CHOICE_SELECTOR) || null;
}

function parseMatchingAnswerReference(referenceText, candidateTexts, label = "") {
  if (!candidateTexts || candidateTexts.length === 0) return "";

  const normalizedReference = normalizeChoiceText(String(referenceText || ""));
  if (!normalizedReference) return "";

  // Support common AI shorthand like "#2", "choice 3", or "row 1".
  const parseNumericReference = (value) => {
    const match = value.match(/^#?(\d+)$/);
    if (!match) return "";

    const index = Number(match[1]) - 1;
    if (Number.isInteger(index) && index >= 0 && index < candidateTexts.length) {
      return candidateTexts[index];
    }

    return "";
  };

  let resolved = parseNumericReference(normalizedReference);
  if (resolved) return resolved;

  const promptPrefixes = /^(?:prompt|row|left)\s*#?\s*/i;
  const choicePrefixes = /^(?:choice|option|item|right|match)\s*#?\s*/i;
  const prefixRegex = label === "prompt" ? promptPrefixes : choicePrefixes;
  const strippedReference = normalizedReference.replace(prefixRegex, "").trim();

  resolved = parseNumericReference(strippedReference);
  if (resolved) return resolved;

  const referenceVariants = dedupeAnswers([
    strippedReference,
    stripWrappingQuotes(strippedReference),
  ]).filter(Boolean);

  for (const variant of referenceVariants) {
    const exactMatch = candidateTexts.find((candidate) =>
      isAnswerMatch(candidate, variant)
    );
    if (exactMatch) return exactMatch;
  }

  for (const variant of referenceVariants) {
    const normalizedTarget = normalizeChoiceText(variant).toLowerCase();
    if (!normalizedTarget) continue;

    const normalizedCandidateMatch = candidateTexts.find((candidate) => {
      return normalizeChoiceText(candidate).toLowerCase() === normalizedTarget;
    });
    if (normalizedCandidateMatch) return normalizedCandidateMatch;

    const partialMatch = candidateTexts.find((candidate) => {
      const normalizedCandidate = normalizeChoiceText(candidate).toLowerCase();
      return (
        normalizedCandidate &&
        (normalizedCandidate.includes(normalizedTarget) ||
          normalizedTarget.includes(normalizedCandidate))
      );
    });
    if (partialMatch) return partialMatch;
  }

  return "";
}

function splitMatchingAnswerSegments(answerText) {
  if (typeof answerText !== "string") return [];

  const initialSegments = answerText
    .split(/\n|;/)
    .map((segment) =>
      segment
        .trim()
        .replace(/^[-*•]\s*/, "")
        .trim()
    )
    .filter(Boolean);

  const expandedSegments = [];
  initialSegments.forEach((segment) => {
    const delimiterCount = (segment.match(/->|=>|:/g) || []).length;
    if (segment.includes(",") && delimiterCount > 1) {
      segment
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((part) => expandedSegments.push(part));
      return;
    }

    expandedSegments.push(segment);
  });

  return expandedSegments;
}

function parseMatchingPairString(answerText) {
  if (typeof answerText !== "string") return null;

  let cleanedText = answerText
    .trim()
    .replace(/^[-*•]\s*/, "")
    .trim();
  if (!/(?:->|=>|:)/.test(cleanedText)) {
    cleanedText = cleanedText.replace(/^\d+[\.)]\s+/, "").trim();
  }
  if (!cleanedText) return null;

  const arrowMatch = cleanedText.match(/^(.*?)\s*(?:->|=>)\s*(.+)$/);
  if (arrowMatch) {
    return {
      promptRef: arrowMatch[1].trim(),
      choiceRef: arrowMatch[2].trim(),
    };
  }

  const colonMatch = cleanedText.match(/^(.*?)\s*:\s*(.+)$/);
  if (colonMatch) {
    return {
      promptRef: colonMatch[1].trim(),
      choiceRef: colonMatch[2].trim(),
    };
  }

  return null;
}

function collectMatchingAnswerEntries(rawAnswer, output) {
  if (!output || rawAnswer === null || rawAnswer === undefined) {
    return;
  }

  if (Array.isArray(rawAnswer)) {
    rawAnswer.forEach((entry) => collectMatchingAnswerEntries(entry, output));
    return;
  }

  if (typeof rawAnswer === "object") {
    // Accept both explicit pair objects and map-like objects.
    const promptCandidate =
      rawAnswer.prompt ??
      rawAnswer.left ??
      rawAnswer.source ??
      rawAnswer.from ??
      rawAnswer.key;
    const choiceCandidate =
      rawAnswer.choice ??
      rawAnswer.match ??
      rawAnswer.right ??
      rawAnswer.target ??
      rawAnswer.to ??
      rawAnswer.answer ??
      rawAnswer.value;

    if (promptCandidate !== undefined && choiceCandidate !== undefined) {
      output.pairs.push({
        promptRef: String(promptCandidate),
        choiceRef: String(choiceCandidate),
      });
      return;
    }

    Object.entries(rawAnswer).forEach(([promptRef, choiceRef]) => {
      output.pairs.push({
        promptRef: String(promptRef),
        choiceRef: String(choiceRef),
      });
    });
    return;
  }

  if (typeof rawAnswer === "string") {
    const parsedArray = tryParseAnswerArrayString(rawAnswer);
    if (parsedArray) {
      collectMatchingAnswerEntries(parsedArray, output);
      return;
    }

    const segments = splitMatchingAnswerSegments(rawAnswer);
    if (!segments.length) {
      const cleaned = normalizeChoiceText(rawAnswer);
      if (cleaned) {
        output.rawStrings.push(cleaned);
        output.sequentialChoices.push(cleaned);
      }
      return;
    }

    segments.forEach((segment) => {
      const pair = parseMatchingPairString(segment);
      if (pair) {
        output.pairs.push(pair);
      } else {
        const cleanedSegment = normalizeChoiceText(segment);
        if (cleanedSegment) {
          output.rawStrings.push(cleanedSegment);
          output.sequentialChoices.push(cleanedSegment);
        }
      }
    });
    return;
  }

  const normalizedPrimitive = normalizeChoiceText(String(rawAnswer));
  if (normalizedPrimitive) {
    output.rawStrings.push(normalizedPrimitive);
    output.sequentialChoices.push(normalizedPrimitive);
  }
}

function normalizeMatchingTargets(container, rawAnswer) {
  const rows = getMatchingRows(container);
  if (!rows.length) return [];

  const prompts = rows.map((row) => getMatchingPromptText(row));
  const choiceTexts = dedupeAnswers(
    getMatchingChoiceItems(container)
      .map((item) => getMatchingChoiceText(item))
      .filter(Boolean)
  );
  if (!prompts.length || !choiceTexts.length) return [];

  const collected = {
    pairs: [],
    sequentialChoices: [],
    rawStrings: [],
  };
  collectMatchingAnswerEntries(rawAnswer, collected);

  const targetByRow = new Map();
  collected.pairs.forEach((pair) => {
    const promptText = parseMatchingAnswerReference(
      pair.promptRef,
      prompts,
      "prompt"
    );
    const choiceText = parseMatchingAnswerReference(
      pair.choiceRef,
      choiceTexts,
      "choice"
    );
    if (!promptText || !choiceText) return;

    const rowIndex = prompts.findIndex((prompt) => isAnswerMatch(prompt, promptText));
    if (rowIndex < 0 || targetByRow.has(rowIndex)) return;

    targetByRow.set(rowIndex, {
      rowIndex,
      promptText: prompts[rowIndex],
      choiceText,
    });
  });

  if (targetByRow.size === 0 && collected.sequentialChoices.length === prompts.length) {
    // If AI only returned ordered choices, map them by row position.
    const orderedChoices = collected.sequentialChoices
      .map((choiceRef) =>
        parseMatchingAnswerReference(choiceRef, choiceTexts, "choice")
      )
      .filter(Boolean);

    if (orderedChoices.length === prompts.length) {
      orderedChoices.forEach((choiceText, rowIndex) => {
        targetByRow.set(rowIndex, {
          rowIndex,
          promptText: prompts[rowIndex],
          choiceText,
        });
      });
    }
  }

  return prompts.map((promptText, rowIndex) => {
    const target = targetByRow.get(rowIndex);
    return {
      rowIndex,
      promptText,
      choiceText: target ? target.choiceText : "",
    };
  });
}

async function moveMatchingChoiceToRow(container, card, target, current) {
  const {rowIndex, promptText} = target;
  const row = getMatchingRows(container)[rowIndex];
  if (!current() || getMatchingPromptText(row) !== promptText) return false;

  const zones = Array.from(row.querySelectorAll(MATCHING_DROP_ZONE_SELECTOR))
    .filter((zone) => zone.getClientRects().length);
  if (zones.length !== 1 || !card.isConnected || !card.matches('[draggable="true"]') ||
      !card.getClientRects().length) return false;

  const zone = zones[0];
  const key = card.dataset.itemKey;
  const dataTransfer = new DataTransfer();
  const emit = (element, type) => {
    const {left, top, width, height} = element.getBoundingClientRect();
    const recipient = element.isConnected ? element : container.ownerDocument;
    return recipient.dispatchEvent(new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: left + width / 2,
      clientY: top + height / 2,
    }));
  };

  if (!emit(card, "dragstart")) return false;
  try {
    // Let SmartBook initialize its drag state before targeting the row.
    await delay(40);
    if (!current() || !zone.isConnected) return false;
    emit(zone, "dragenter");
    emit(zone, "dragover");
    await delay(40);
    if (!current() || !zone.isConnected) return false;
    emit(zone, "drop");
  } finally {
    emit(card, "dragend");
  }

  // SmartBook can replace the dragged node. Verify the card key in the
  // rendered response row before allowing the runner to check the answer.
  for (let attempt = 0; attempt < 12 && current(); attempt += 1) {
    const renderedRow = getMatchingRows(container)[rowIndex];
    if (getMatchingPromptText(renderedRow) === promptText &&
        getMatchingRowChoiceItem(renderedRow)?.dataset.itemKey === key) return true;
    await delay(50);
  }
  return false;
}

function formatMatchingTargetsForAlert(container, rawAnswer) {
  const resolvedTargets = normalizeMatchingTargets(container, rawAnswer);
  const resolvedLines = resolvedTargets
    .filter((target) => target.choiceText)
    .map((target) => `${target.promptText} -> ${target.choiceText}`);
  if (resolvedLines.length > 0) {
    return resolvedLines;
  }

  const collected = {
    pairs: [],
    sequentialChoices: [],
    rawStrings: [],
  };
  collectMatchingAnswerEntries(rawAnswer, collected);

  const pairLines = collected.pairs
    .map((pair) => {
      const promptRef = normalizeChoiceText(pair.promptRef);
      const choiceRef = normalizeChoiceText(pair.choiceRef);
      if (!promptRef || !choiceRef) return "";
      return `${promptRef} -> ${choiceRef}`;
    })
    .filter(Boolean);

  const fallbackLines = dedupeAnswers(
    pairLines.concat(collected.sequentialChoices, collected.rawStrings).filter(Boolean)
  );

  return fallbackLines;
}

async function applyMatchingAnswer(container, rawAnswer, isCurrent) {
  const current = () => container.isConnected && isCurrent();
  const targets = normalizeMatchingTargets(container, rawAnswer);
  if (!current() || !targets.length || targets.some((target) => !target.choiceText)) return false;

  const choices = getMatchingChoiceItems(container);
  const plan = targets.map((target) => {
    const matches = choices.filter((card) => isAnswerMatch(getMatchingChoiceText(card), target.choiceText));
    return matches.length === 1 ? matches[0] : null;
  });
  if (plan.includes(null) || new Set(plan).size !== targets.length) return false;

  for (const target of targets) {
    if (!current()) return false;
    const row = getMatchingRows(container)[target.rowIndex];
    if (getMatchingPromptText(row) !== target.promptText) return false;
    if (isAnswerMatch(getMatchingChoiceText(getMatchingRowChoiceItem(row)), target.choiceText)) continue;

    const key = plan[target.rowIndex].dataset.itemKey;
    const card = key && getMatchingChoiceItems(container).find((choice) => choice.dataset.itemKey === key);
    if (!card || !await moveMatchingChoiceToRow(container, card, target, current)) return false;
  }

  return current() && targets.every(({rowIndex, promptText, choiceText}) => {
    const row = getMatchingRows(container)[rowIndex];
    return getMatchingPromptText(row) === promptText &&
      isAnswerMatch(getMatchingChoiceText(getMatchingRowChoiceItem(row)), choiceText);
  });
}


globalThis.CourseDemoInteractions={applyMatchingAnswer,applyOrderingAnswer};})();
