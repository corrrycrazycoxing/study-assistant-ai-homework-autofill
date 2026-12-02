StudyConfig.boot('mcgraw', (chrome) => {

let legacySettings={...StudyConfig.defaults.mcgraw},legacyEpoch=0;
const legacyReady=chrome.storage.sync.get(null).then(v=>Object.assign(legacySettings,v));
const legacyPacer=StudyPacing.create(()=>legacySettings,()=>{isAutomating=false;updateUnifiedStopped();},'mcgraw');
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='sync')for(const key of Object.keys(legacySettings))if(changes[key])legacySettings[key]=changes[key].newValue;});
async function askUnified(question) {
  const mine=++legacyEpoch;
  unifiedRequestId=crypto.randomUUID();unifiedSignature=JSON.stringify(question);
  const id=unifiedRequestId;
  try{
    await legacyReady;
    const current=()=>isAutomating&&mine===legacyEpoch&&unifiedRequestId===id&&JSON.stringify(parseQuestion())===unifiedSignature;
    if(!current())return;
    const root=document.querySelector('.probe-container');let imageToken;
    if(root&&StudyMedia.graphics(root).length){
      if(!legacySettings.includePictures)throw Error('Picture detected. Enable Include Pictures or enter this question manually.');
      imageToken=await StudyMedia.capture(chrome,root,id,current);
    }
    if(!current())return;
    const result=await chrome.runtime.sendMessage({type:'sendQuestionToChatGPT',id,question,imageToken});
    if(!result?.received)throw Error(result?.error||'Could not connect to the AI tab.');
  }catch(error){if(mine===legacyEpoch){isAutomating=false;updateUnifiedStopped();globalThis.StudyMonitor?.notice(error.message);}}
}
function updateUnifiedStopped(){
  legacyEpoch++;legacyPacer.cancel();
  resultWatchKey='';resultWatchSince=0;resultRecoveryStatus='';
  unifiedRequestId=null;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
  globalThis.StudyMonitor?.report();
}
let messageListener = null;
let isAutomating = false;
let unifiedRequestId = null, unifiedSignature = null;
let lastIncorrectQuestion = null;
let lastCorrectAnswer = null;
let doubleCreditMode = false;
let randomConfidence = false;
let pauseBeforeSubmit = false;
let waitingForDuplicateCompletion = false;
let currentResponse = null;
let matchingPauseIntervalId = null;
let resultTransitionActive=null,resultWatchKey='',resultWatchSince=0,resultRecoveryStatus='';
const LOG_PREFIX = "[Auto-McGraw][mhe]";

chrome.storage.sync.get(["doubleCreditMode", "randomConfidence", "pauseBeforeSubmit"], function (data) {
  doubleCreditMode = data.doubleCreditMode || false;
  randomConfidence = data.randomConfidence || false;
  pauseBeforeSubmit = data.pauseBeforeSubmit || false;
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.doubleCreditMode) {
    doubleCreditMode = changes.doubleCreditMode.newValue;
  }
  if (changes.randomConfidence) {
    randomConfidence = changes.randomConfidence.newValue;
  }
  if (changes.pauseBeforeSubmit) {
    pauseBeforeSubmit = changes.pauseBeforeSubmit.newValue;
  }
});

function getConfidenceSelector() {
  if (!randomConfidence) {
    return '[data-automation-id="confidence-buttons--high_confidence"]:not([disabled])';
  }
  const levels = [
    "high_confidence",
    "medium_confidence",
    "low_confidence",
  ];
  const pick = levels[Math.floor(Math.random() * levels.length)];
  return `[data-automation-id="confidence-buttons--${pick}"]:not([disabled])`;
}

function setupMessageListener() {
  if (messageListener) {
    chrome.runtime.onMessage.removeListener(messageListener);
  }

  messageListener = (message, sender, sendResponse) => {
    if(message.type==='studyPlatform'){sendResponse({platform:'mcgraw'});return;}
    if(message.type==='studyStop'||message.type==='stopAutomation'){
      isAutomating=false;updateUnifiedStopped();
      if(typeof clearMatchingPauseWatcher==='function')clearMatchingPauseWatcher();
      sendResponse({received:true});return;
    }

    if (message.type === "ping") {
      const container = document.querySelector(".probe-container");
      sendResponse({ received: true, ready: !!container });
      return true;
    }

    if (message.type === "processChatGPTResponse") {
      if(!isAutomating || message.id!==unifiedRequestId || JSON.stringify(parseQuestion())!==unifiedSignature){
        isAutomating=false;updateUnifiedStopped();sendResponse({received:false});return;
      }
      unifiedRequestId=null;

      if (
        doubleCreditMode &&
        !message.isDuplicateTab &&
        !waitingForDuplicateCompletion
      ) {
        currentResponse = message.response;
        processDoubleCreditResponse(message.response);
      } else {
        void processChatGPTResponse(message.response).catch((error) => {
          handleProcessResponseError(error);
        });
      }
      sendResponse({ received: true });
      return true;
    }

    if (message.type === "processDuplicateTab") {
      processDuplicateTabAnswering(message.response);
      sendResponse({ received: true });
      return true;
    }

    if (message.type === "completeDoubleCredit") {
      completeDoubleCreditFlow();
      sendResponse({ received: true });
      return true;
    }

    if (message.type === "alertMessage") {
      alert(message.message);
      sendResponse({ received: true });
      return true;
    }

    if (message.type === "stopAutomation") {
      isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
      clearMatchingPauseWatcher();
      updateButtonState();
      sendResponse({ received: true });
      return true;
    }
  };

  chrome.runtime.onMessage.addListener(messageListener);
}

function updateButtonState() {
  if(!isAutomating){legacyEpoch++;legacyPacer.cancel();}
  globalThis.StudyMonitor?.report();
}

function handleProcessResponseError(error) {
  legacyEpoch++;legacyPacer.cancel();
  console.error("Error processing response:", error);
  isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
  waitingForDuplicateCompletion = false;
  clearMatchingPauseWatcher();
  updateButtonState();
}

async function processDoubleCreditResponse(responseText) {
  try {
    if (handleTopicOverview()) return;
    if (handleForcedLearning()) return;

    const response = StudySecurity.parse(responseText);
    const answers = Array.isArray(response.answer)
      ? response.answer
      : [response.answer];

    const container = document.querySelector(".probe-container");
    if (!container) return;

    if (container.querySelector(".awd-probe-type-matching, .awd-probe-type-sortable")) {
      alert(
        "Matching and ordering questions are not supported in double credit mode. Please complete manually."
      );
      isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
      updateButtonState();
      return;
    }

    await fillInAnswers(answers, container);

    waitingForDuplicateCompletion = true;
    chrome.runtime.sendMessage({ type: "createDuplicateTab" });
  } catch (e) {
    console.error("Error processing double credit response:", e);
    isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
    updateButtonState();
  }
}

function processDuplicateTabAnswering(responseText) {
  try {

    const response = StudySecurity.parse(responseText);
    const answers = Array.isArray(response.answer)
      ? response.answer
      : [response.answer];


    waitForElement(".probe-container", 5000)
      .then((container) => {

        setTimeout(async () => {
          await fillInAnswers(answers, container);

          waitForElement(
            getConfidenceSelector(),
            3000
          )
            .then((button) => {
              button.click();

              setTimeout(() => {
                chrome.runtime.sendMessage({ type: "finishDoubleCredit" });

                setTimeout(() => {
                  chrome.runtime.sendMessage({ type: "closeDuplicateTab" });
                }, 300);
              }, 800);
            })
            .catch((error) => {
              console.error(
                "Could not find high confidence button in duplicate tab:",
                error
              );
            });
        }, 500);
      })
      .catch((error) => {
        console.error(
          "Could not find probe container in duplicate tab:",
          error
        );
      });
  } catch (e) {
    console.error("Error processing duplicate tab:", e);
  }
}

function completeDoubleCreditFlow() {
  waitingForDuplicateCompletion = false;

  const container = document.querySelector(".probe-container");
  if (!container) return;

  waitForElement(
    getConfidenceSelector(),
    3000
  ).then((button) => {
    button.click();

    setTimeout(() => {
      checkForCorrectAnswer(container);

      waitForElement(".next-button", 5000)
        .then((nextButton) => {
          nextButton.click();

          chrome.runtime.sendMessage({ type: "resetTabTracking" });

          if (isAutomating) {
            setTimeout(() => {
              checkForNextStep();
            }, 800);
          }
        })
        .catch((error) => {
          console.error("Automation error:", error);
          isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
          updateButtonState();
        });
    }, 800);
  });
}

async function fillInAnswers(answers, container) {

  if (container.querySelector(".awd-probe-type-fill_in_the_blank")) {
    const inputs = container.querySelectorAll("input.fitb-input");

    for(const [index,input] of [...inputs].entries())if(answers[index])await legacyPacer.setText(input,String(answers[index]),()=>isAutomating&&container.isConnected);
  } else {
    const choices = container.querySelectorAll(
      'input[type="radio"], input[type="checkbox"]'
    );

    choices.forEach((choice, index) => {
      const label = choice.closest("label");
      if (label) {
        const choiceText = label
          .querySelector(".choiceText")
          ?.textContent.trim();

        if (choiceText) {
          const shouldBeSelected = answers.some((ans) => {
            const match1 = choiceText === ans;
            const choiceWithoutPeriod = choiceText.replace(/\.$/, "");
            const answerWithoutPeriod = ans.replace(/\.$/, "");
            const match2 = choiceWithoutPeriod === answerWithoutPeriod;
            const match3 = choiceText === ans + ".";
            const match4 = choiceText.includes(ans) || ans.includes(choiceText);

            if (match1 || match2 || match3 || match4) {
              return true;
            }
            return false;
          });

          if (shouldBeSelected) {
            choice.click();
          }
        }
      }
    });
  }
}

function checkForCorrectAnswer(container) {
  const incorrectMarker = container.querySelector(
    ".awd-probe-correctness.incorrect"
  );
  if (incorrectMarker) {
    const correctionData = extractCorrectAnswer();
    if (correctionData && correctionData.answer) {
      lastIncorrectQuestion = correctionData.question;
      lastCorrectAnswer = cleanAnswer(correctionData.answer);
      console.log(
        "Found incorrect answer. Correct answer is:",
        lastCorrectAnswer
      );
    }
  }
}

function handleTopicOverview() {
  const continueButton = document.querySelector(
    "awd-topic-overview-button-bar .next-button, .button-bar-wrapper .next-button"
  );

  if (
    continueButton &&
    continueButton.textContent.trim().toLowerCase().includes("continue")
  ) {
    continueButton.click();

    setTimeout(() => {
      if (isAutomating) {
        checkForNextStep();
      }
    }, 1000);

    return true;
  }
  return false;
}

function clearMatchingPauseWatcher() {
  if (matchingPauseIntervalId !== null) {
    clearInterval(matchingPauseIntervalId);
    matchingPauseIntervalId = null;
  }
}

function stablePromptText(promptEl, questionType) {
  if (!promptEl) return "";
  if (questionType !== "fill_in_the_blank") {
    return promptEl.textContent?.trim() || "";
  }

  const promptClone = promptEl.cloneNode(true);

  // McGraw replaces a blank's input with a scored response after checking.
  // Treat either rendering as the same blank so Auto can still click Next.
  promptClone
    .querySelectorAll(
      ".response-container, .fitb-answer-container, span.fitb-span"
    )
    .forEach((response) => {
      if (response.parentNode) {
        response.replaceWith(document.createTextNode("[BLANK]"));
      }
    });
  promptClone.querySelectorAll("input.fitb-input").forEach((input) => {
    if (input.parentNode) {
      input.replaceWith(document.createTextNode("[BLANK]"));
    }
  });
  promptClone
    .querySelectorAll("span.blank-label, span.correctness, span._visuallyHidden")
    .forEach((span) => span.remove());

  return promptClone.textContent?.trim() || "";
}

function getQuestionSignature(container) {
  if (!container) return "";

  const questionType = detectQuestionType(container);
  if (questionType === "sortable") {
    // Scoring removes drag IDs. Keep response text stable and exclude the answer key.
    const choices = Array.from(container.querySelectorAll('.sortable-component .responses-container .choice-item:not(.-correct-answer)')).map(getMatchingChoiceText).sort();
    return `sortable::${normalizeChoiceText(container.querySelector('.prompt')?.textContent || '')}::${JSON.stringify(choices)}`;
  }
  if (questionType === "matching") {
    const promptText =
      container.querySelector(".prompt")?.textContent?.trim() || "";
    const prompts = Array.from(
      container.querySelectorAll(".match-prompt .content")
    )
      .map((el) => normalizeChoiceText(el.textContent))
      .filter(Boolean)
      .join("|");

    return `${questionType}::${normalizeChoiceText(promptText)}::${prompts}`;
  }

  const promptText = stablePromptText(
    container.querySelector(".prompt"),
    questionType
  );

  return `${questionType}::${normalizeChoiceText(promptText)}`;
}

function waitForMcGrawNextQuestion(questionSignature, epoch) {
  const retryLimit = 30;
  const pollInterval = 500;
  const retryEvery = 6;

  return new Promise((resolve, reject) => {
    let attempt = 0;
    let leftAnsweredQuestion = false;

    const poll = () => {
      if (!isAutomating || epoch !== legacyEpoch) {
        resolve(false);
        return;
      }

      if(smartbookCompletionProof()){resolve('complete');return;}

      // Let the existing page-flow handlers take over these states after we
      // leave this waiter, rather than starting a second async handler here.
      const overviewContinue = document.querySelector(
        "awd-topic-overview-button-bar .next-button, .button-bar-wrapper .next-button"
      );
      const forcedLearning = document.querySelector(
        ".forced-learning .alert-error"
      );
      if (
        overviewContinue?.textContent?.trim().toLowerCase().includes("continue") ||
        forcedLearning
      ) {
        resolve(true);
        return;
      }

      const activeContainer = document.querySelector(".probe-container");
      const nextButton = document.querySelector(".next-button");
      const hasGradingFeedback = Boolean(
        activeContainer?.querySelector(".awd-probe-correctness")
      );
      const answerable = Boolean(
        activeContainer &&
          !activeContainer.querySelector(".forced-learning") &&
          !hasGradingFeedback &&
          !nextButton
      );

      if (
        answerable &&
        (leftAnsweredQuestion ||
          getQuestionSignature(activeContainer) !== questionSignature)
      ) {
        resolve(true);
        return;
      }

      if (!answerable) leftAnsweredQuestion = true;
      if (nextButton && !nextButton.disabled && !nextButton.hidden && attempt % retryEvery === retryEvery - 1) {
        nextButton.click();
      }

      attempt += 1;
      if (attempt >= retryLimit) {
        reject(
          new Error("McGraw did not open the next question after several Next attempts.")
        );
        return;
      }

      setTimeout(poll, pollInterval);
    };

    poll();
  });
}

function smartbookCompletionProof(){
  const visible=el=>el?.isConnected&&el.getClientRects().length>0&&!el.closest('[hidden],[aria-hidden="true"]');
  const heading=[...document.querySelectorAll('main h1,[role="main"] h1')].find(el=>visible(el)&&/\byou(?:'|’)?ve completed this assignment\.?$/i.test(el.textContent.trim()));
  const back=[...document.querySelectorAll('button')].filter(el=>visible(el)&&!el.disabled&&/^back to assignments$/i.test(el.textContent.trim()));
  return !!heading&&back.length===1&&!document.querySelector('.probe-container');
}
async function finishSmartbookAssignment(epoch){
  if(!isAutomating||epoch!==legacyEpoch||!smartbookCompletionProof())return false;
  const result=await chrome.runtime.sendMessage({type:'canvasCourseSmartbookFinished',confirmed:true}).catch(()=>null);
  if(!isAutomating||epoch!==legacyEpoch)return false;
  isAutomating=false;updateUnifiedStopped();
  globalThis.StudyMonitor?.notice(result?.verified?'SmartBook completion confirmed. Continuing Course Auto…':'SmartBook assignment completed and confirmed.');
  return true;
}
function readMcGrawGradedResult(){
  const container=document.querySelector('.probe-container');
  if(!container||container.querySelector('.forced-learning'))return null;
  const visible=el=>el?.isConnected&&el.getClientRects().length>0&&!el.closest('[hidden],[aria-hidden="true"]');
  const marker=container.querySelector('.probe-header .awd-probe-correctness.correct,.probe-header .awd-probe-correctness.incorrect');
  if(!visible(marker))return null;
  const buttons=[...document.querySelectorAll('button.next-button')].filter(button=>visible(button)&&!button.disabled&&button.getAttribute('aria-disabled')!=='true'&&/^(?:next question|complete assignment)$/i.test(button.textContent.trim()));
  if(buttons.length!==1)return null;
  const signature=getQuestionSignature(container);if(!signature)return null;
  const complete=/^complete assignment$/i.test(buttons[0].textContent.trim());
  if(complete){
    const progress=document.querySelector('[role="complementary"][aria-label="Assignment Progress"]');
    const match=visible(progress)&&progress.textContent.replace(/\s+/g,' ').trim().match(/\b(\d+)\s+of\s+(\d+)\s+Concepts completed\b/i);
    if(!match||Number(match[1])<1||Number(match[1])!==Number(match[2]))return null;
  }
  return {container,next:buttons[0],signature,complete};
}
async function advanceMcGrawGradedResult(signature,epoch){
  if(resultTransitionActive?.epoch===legacyEpoch||!isAutomating||epoch!==legacyEpoch||pauseBeforeSubmit||doubleCreditMode||waitingForDuplicateCompletion)return false;
  const result=readMcGrawGradedResult();if(!result||result.signature!==signature)return false;
  const transition={epoch};resultTransitionActive=transition;let advanced=false;
  try{
    checkForCorrectAnswer(result.container);
    if(!isAutomating||epoch!==legacyEpoch||document.querySelector('.probe-container')!==result.container)return false;
    if(result.complete){resultRecoveryStatus='Completing the finished SmartBook assignment…';globalThis.StudyMonitor?.report();}
    result.next.click();
    advanced=await waitForMcGrawNextQuestion(signature,epoch);
    if(advanced==='complete'){await finishSmartbookAssignment(epoch);return true;}
    return advanced;
  }finally{
    if(resultTransitionActive===transition)resultTransitionActive=null;
    if(advanced===true&&isAutomating&&epoch===legacyEpoch){
      resultWatchKey='';resultWatchSince=0;resultRecoveryStatus='';
      checkForNextStep().catch(handleProcessResponseError);
    }
  }
}
async function recoverStalledMcGrawResult(){
  if(!isAutomating||pauseBeforeSubmit||doubleCreditMode||waitingForDuplicateCompletion||unifiedRequestId||resultTransitionActive?.epoch===legacyEpoch){resultWatchKey='';resultWatchSince=0;return;}
  if(smartbookCompletionProof()){await finishSmartbookAssignment(legacyEpoch);return;}
  const result=readMcGrawGradedResult();if(!result){resultWatchKey='';resultWatchSince=0;resultRecoveryStatus='';return;}
  const key=legacyEpoch+'::'+result.signature;
  if(key!==resultWatchKey){resultWatchKey=key;resultWatchSince=Date.now();return;}
  if(Date.now()-resultWatchSince<6000)return;
  resultRecoveryStatus='Recovering a completed SmartBook result · opening the next question…';
  globalThis.StudyMonitor?.report();
  try{await advanceMcGrawGradedResult(result.signature,legacyEpoch);}
  catch(error){
    if(!isAutomating)return;
    handleProcessResponseError(error);
    globalThis.StudyMonitor?.notice('SmartBook recovery could not verify the next question after bounded Next attempts. Auto stopped; your saved result remains.');
  }
}

function pauseForManualMatchingAndResume(questionSignature) {
  if (!questionSignature) return;

  clearMatchingPauseWatcher();

  // After manual fallback, resume only when the user advances to a different question.
  matchingPauseIntervalId = setInterval(() => {
    if (!isAutomating) {
      clearMatchingPauseWatcher();
      return;
    }

    const currentContainer = document.querySelector(".probe-container");
    if (!currentContainer) return;

    const currentSignature = getQuestionSignature(currentContainer);
    if (currentSignature && currentSignature !== questionSignature) {
      clearMatchingPauseWatcher();

      setTimeout(() => {
        if (isAutomating) {
          checkForNextStep();
        }
      }, 500);
    }
  }, 400);
}

function handleForcedLearning() {
  const forcedLearningAlert = document.querySelector(
    ".forced-learning .alert-error"
  );
  if (forcedLearningAlert) {
    const readButton = document.querySelector(
      '[data-automation-id="lr-tray_reading-button"]'
    );
    if (readButton) {
      readButton.click();

      waitForElement('[data-automation-id="reading-questions-button"]', 10000)
        .then((toQuestionsButton) => {
          toQuestionsButton.click();
          return waitForElement(".next-button", 10000);
        })
        .then((nextButton) => {
          nextButton.click();
          if (isAutomating) {
            setTimeout(() => {
              checkForNextStep();
            }, 1000);
          }
        })
        .catch((error) => {
          console.error("Error in forced learning flow:", error);
          isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
          clearMatchingPauseWatcher();
          updateButtonState();
        });
      return true;
    }
  }
  return false;
}

async function checkForNextStep() {
  if (!isAutomating||resultTransitionActive?.epoch===legacyEpoch||unifiedRequestId) return;

  if (handleTopicOverview()) {
    return;
  }

  if (handleForcedLearning()) {
    return;
  }

  if(smartbookCompletionProof()){await finishSmartbookAssignment(legacyEpoch);return;}
  const graded=readMcGrawGradedResult();
  if(graded&&!pauseBeforeSubmit&&!doubleCreditMode&&!waitingForDuplicateCompletion){await advanceMcGrawGradedResult(graded.signature,legacyEpoch);return;}
  const container = document.querySelector(".probe-container");
  if (container && !container.querySelector(".forced-learning")) {
    const signature=getQuestionSignature(container),type=detectQuestionType(container);
    const special=[...container.querySelectorAll('input[type="range"],[role="slider"],[draggable="true"],.awd-probe-type-matching,.matching-component')].find(e=>e.getClientRects().length&&!e.closest('[hidden],[aria-hidden="true"],.video-player,.video-js,.audio-player,[aria-label="Video Player"]'));
    try{
      const inspection=await chrome.runtime.sendMessage({type:'canvasCourseRechargeStep',key:StudySecurity.hash(signature),unsupported:special?(type||'slider / drag control'):!type?'unrecognized question controls':''});
      if(!isAutomating||getQuestionSignature(document.querySelector('.probe-container'))!==signature)return;
      if(inspection?.tester&&!inspection.proceed){isAutomating=false;updateUnifiedStopped();globalThis.StudyMonitor?.notice(inspection.found?'Tester tagged this SmartBook question for inspection.':'Question type tester stopped.');return;}
    }catch(error){isAutomating=false;updateUnifiedStopped();globalThis.StudyMonitor?.notice(error.message);return;}
    const qData = parseQuestion();
    if (qData) {
      askUnified(qData);
    } else {
      const result=await chrome.runtime.sendMessage({type:'canvasCourseRechargeStep',key:StudySecurity.hash(signature),unsupported:'Question fields could not be read by the answer workflow.'}).catch(()=>null);
      if(result?.tester){isAutomating=false;updateUnifiedStopped();globalThis.StudyMonitor?.notice('Tester tagged unreadable SmartBook fields for inspection.');}
    }
  }
}

function detectQuestionType(container) {
  if (container.querySelector(".awd-probe-type-multiple_choice")) {
    return "multiple_choice";
  }
  if (container.querySelector(".awd-probe-type-true_false")) {
    return "true_false";
  }
  if (container.querySelector(".awd-probe-type-multiple_select")) {
    return "multiple_select";
  }
  if (container.querySelector(".awd-probe-type-fill_in_the_blank")) {
    return "fill_in_the_blank";
  }
  if (container.querySelector(".awd-probe-type-select_text")) {
    return "select_text";
  }
  if (container.querySelector(".awd-probe-type-matching")) {
    return "matching";
  }
  if (container.querySelector(".awd-probe-type-sortable .sortable-component")) {
    return "sortable";
  }
  return "";
}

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

function extractCorrectAnswer() {
  const container = document.querySelector(".probe-container");
  if (!container) return null;

  const incorrectMarker = container.querySelector(
    ".awd-probe-correctness.incorrect"
  );
  if (!incorrectMarker) return null;

  const questionType = detectQuestionType(container);

  let questionText = "";
  const promptEl = container.querySelector(".prompt");

  if (questionType === "fill_in_the_blank" && promptEl) {
    const promptClone = promptEl.cloneNode(true);

    const spans = promptClone.querySelectorAll(
      "span.response-container, span.fitb-span, span.blank-label, span.correctness, span._visuallyHidden"
    );
    spans.forEach((span) => span.remove());

    const inputs = promptClone.querySelectorAll("input.fitb-input");
    inputs.forEach((input) => {
      const blankMarker = document.createTextNode("[BLANK]");
      input.parentNode.replaceChild(blankMarker, input);
    });

    questionText = promptClone.textContent.trim();
  } else {
    questionText = promptEl ? promptEl.textContent.trim() : "";
  }

  let correctAnswer = null;

  if (questionType === "multiple_choice" || questionType === "true_false") {
    try {
      const answerContainer = container.querySelector(
        ".answer-container .choiceText"
      );
      if (answerContainer) {
        correctAnswer = answerContainer.textContent.trim();
      } else {
        const correctAnswerContainer = container.querySelector(
          ".correct-answer-container"
        );
        if (correctAnswerContainer) {
          const answerText =
            correctAnswerContainer.querySelector(".choiceText");
          if (answerText) {
            correctAnswer = answerText.textContent.trim();
          } else {
            const answerDiv = correctAnswerContainer.querySelector(".choice");
            if (answerDiv) {
              correctAnswer = answerDiv.textContent.trim();
            }
          }
        }
      }
    } catch (e) {
      console.error("Error extracting multiple choice answer:", e);
    }
  } else if (questionType === "multiple_select") {
    try {
      const correctAnswersList = container.querySelectorAll(
        ".correct-answer-container .choice"
      );
      if (correctAnswersList && correctAnswersList.length > 0) {
        correctAnswer = Array.from(correctAnswersList).map((el) => {
          const choiceText = el.querySelector(".choiceText");
          return choiceText
            ? choiceText.textContent.trim()
            : el.textContent.trim();
        });
      }
    } catch (e) {
      console.error("Error extracting multiple select answers:", e);
    }
  } else if (questionType === "fill_in_the_blank") {
    try {
      const correctAnswersList = container.querySelectorAll(".correct-answers");

      if (correctAnswersList && correctAnswersList.length > 0) {
        if (correctAnswersList.length === 1) {
          const correctAnswerEl =
            correctAnswersList[0].querySelector(".correct-answer");
          if (correctAnswerEl) {
            correctAnswer = correctAnswerEl.textContent.trim();
          } else {
            const answerText = correctAnswersList[0].textContent.trim();
            if (answerText) {
              const match = answerText.match(/:\s*(.+)$/);
              correctAnswer = match ? match[1].trim() : answerText;
            }
          }
        } else {
          correctAnswer = Array.from(correctAnswersList).map((field) => {
            const correctAnswerEl = field.querySelector(".correct-answer");
            if (correctAnswerEl) {
              return correctAnswerEl.textContent.trim();
            } else {
              const answerText = field.textContent.trim();
              const match = answerText.match(/:\s*(.+)$/);
              return match ? match[1].trim() : answerText;
            }
          });
        }
      }
    } catch (e) {
      console.error("Error extracting fill in the blank answers:", e);
    }
  } else if (questionType === "select_text") {
    try {
      const correctAnswersList = Array.from(
        container.querySelectorAll(
          ".correct-answer-container .choice.-interactive, .correct-answer-container .choiceText, .correct-answer-container .choice"
        )
      )
        .map((el) => el.textContent.trim())
        .filter(Boolean);

      if (correctAnswersList.length === 1) {
        correctAnswer = correctAnswersList[0];
      } else if (correctAnswersList.length > 1) {
        correctAnswer = correctAnswersList;
      }
    } catch (e) {
      console.error("Error extracting select text answers:", e);
    }
  }

  if (questionType === "matching") {
    return null;
  }

  if (correctAnswer === null) {
    console.error("Failed to extract correct answer for", questionType);
    return null;
  }

  return {
    question: questionText,
    answer: correctAnswer,
    type: questionType,
  };
}

function cleanAnswer(answer) {
  if (!answer) return answer;

  if (Array.isArray(answer)) {
    return answer.map((item) => cleanAnswer(item));
  }

  if (typeof answer === "string") {
    let cleanedAnswer = answer.trim();

    cleanedAnswer = cleanedAnswer.replace(/^Field \d+:\s*/, "");

    if (cleanedAnswer.includes(" or ")) {
      cleanedAnswer = cleanedAnswer.split(" or ")[0].trim();
    }

    return cleanedAnswer;
  }

  return answer;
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

function flattenAnswerValues(value, output = []) {
  if (value === null || value === undefined) {
    return output;
  }

  if (Array.isArray(value)) {
    value.forEach((item) => flattenAnswerValues(item, output));
    return output;
  }

  if (typeof value === "string") {
    const parsedArray = tryParseAnswerArrayString(value);
    if (parsedArray) {
      flattenAnswerValues(parsedArray, output);
      return output;
    }

    const trimmed = value.trim();
    if (trimmed) {
      output.push(trimmed);
    }
    return output;
  }

  output.push(String(value));
  return output;
}

function splitCompoundAnswer(answerText) {
  if (typeof answerText !== "string") return [];

  const trimmed = answerText.trim();
  if (!trimmed) return [];

  let parts = trimmed
    .split(/\n|;|,/)
    .map((part) =>
      part
        .trim()
        .replace(/^[-*•]\s*/, "")
        .replace(/^\d+[\).\-\s]+/, "")
        .replace(/^["'`]|["'`]$/g, "")
        .trim()
    )
    .filter(Boolean);

  if (parts.length <= 1 && /\band\b/i.test(trimmed)) {
    parts = trimmed
      .split(/\band\b/i)
      .map((part) =>
        part
          .trim()
          .replace(/^[-*•]\s*/, "")
          .replace(/^\d+[\).\-\s]+/, "")
          .replace(/^["'`]|["'`]$/g, "")
          .trim()
      )
      .filter(Boolean);
  }

  return parts;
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

function getQuestionChoices(container, questionType) {
  if (questionType === "select_text") {
    return Array.from(
      container.querySelectorAll(".select-text-component .choice.-interactive")
    )
      .map((el) => el.textContent.trim())
      .filter(Boolean);
  }

  return Array.from(container.querySelectorAll(".choiceText"))
    .map((el) => el.textContent.trim())
    .filter(Boolean);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function extractChoicesFromCombinedAnswer(answerText, questionChoices) {
  if (typeof answerText !== "string" || questionChoices.length === 0) {
    return [];
  }

  const normalizedAnswer = normalizeChoiceText(answerText).toLowerCase();
  if (!normalizedAnswer) return [];

  return questionChoices.filter((choice) => {
    const normalizedChoice = normalizeChoiceText(choice).toLowerCase();
    return normalizedChoice && normalizedAnswer.includes(normalizedChoice);
  });
}

function normalizeResponseAnswers(rawAnswer, questionType, container) {
  if (questionType === "matching") {
    return formatMatchingTargetsForAlert(container, rawAnswer);
  }

  const flattenedAnswers = flattenAnswerValues(rawAnswer);
  if (flattenedAnswers.length === 0) return [];

  const isMultiChoiceType =
    questionType === "multiple_select" || questionType === "select_text";

  if (isMultiChoiceType && flattenedAnswers.length === 1) {
    const combinedAnswer = flattenedAnswers[0];
    const questionChoices = getQuestionChoices(container, questionType);
    const extractedChoices = extractChoicesFromCombinedAnswer(
      combinedAnswer,
      questionChoices
    );

    if (extractedChoices.length > 0) {
      return dedupeAnswers(extractedChoices);
    }

    const splitAnswers = splitCompoundAnswer(combinedAnswer);
    if (splitAnswers.length > 1) {
      return dedupeAnswers(splitAnswers);
    }
  }

  return dedupeAnswers(flattenedAnswers);
}

async function fillInAnswersPaced(answers,container,current){
  if(container.querySelector('.awd-probe-type-fill_in_the_blank')){
    const inputs=Array.from(container.querySelectorAll('input.fitb-input'));
    if(answers.length!==inputs.length)throw Error('The answer did not include every blank. Enter it manually.');
    for(const [index,input] of inputs.entries()){
      await legacyPacer.beforeField(index,inputs.length,current);
      await legacyPacer.setText(input,String(answers[index]),current);
    }
  }else{await legacyPacer.beforeField(0,1,current);legacyPacer.check(current);await fillInAnswers(answers,container);}
}
function showGuidedWalkthrough(response){
  const answer=Array.isArray(response.answer)?response.answer.join('\n'):JSON.stringify(response.answer??'No confident answer was returned.');
  globalThis.StudyMonitor?.showPreview('Answer: '+answer+'\n\n'+String(response.explanation||'Review this question before entering an answer.'));
  globalThis.StudyMonitor?.notice('Guided answer ready. Nothing was entered or submitted. Review the steps, then answer the question yourself.');
}
async function processChatGPTResponse(responseText) {
  if (handleTopicOverview()) {
    return;
  }

  if (handleForcedLearning()) {
    return;
  }

  const container = document.querySelector(".probe-container");
  if (!container) return;
  const questionType = detectQuestionType(container);
  const response = StudySecurity.parse(responseText);
  if(legacySettings.pacingMode==='review'){
    isAutomating=false;updateUnifiedStopped();
    showGuidedWalkthrough(response);
    return;
  }
  const mine=legacyEpoch,signature=getQuestionSignature(container);
  const current=()=>{
    const activeContainer=document.querySelector(".probe-container");
    return isAutomating&&mine===legacyEpoch&&!!activeContainer&&getQuestionSignature(activeContainer)===signature;
  };
  legacyPacer.begin(response.studyTiming||response.suggestedReviewSeconds,container.querySelectorAll('input.fitb-input').length||1,{text:container.textContent,fields:[...container.querySelectorAll('input.fitb-input')].map((el,i)=>({key:'legacy.'+i,el}))});
  legacyPacer.check(current);
  const answers = normalizeResponseAnswers(
    response.answer,
    questionType,
    container
  );

  lastIncorrectQuestion = null;
  lastCorrectAnswer = null;

  if (questionType === "sortable") {
    await legacyPacer.beforeField(0,1,current);legacyPacer.check(current);
    const applied = await applyOrderingAnswer(container, response.answer, current);
    if (!current()) return;
    if (!applied) {
      isAutomating=false;updateUnifiedStopped();
      globalThis.StudyMonitor?.showPreview('Suggested order:\n' + (Array.isArray(response.answer) ? response.answer.join('\n') : String(response.answer || 'No complete order returned.')));
      globalThis.StudyMonitor?.notice('The ordering answer could not be retained. Review the choices before continuing. Nothing was submitted.');
      return;
    }
  } else if (questionType === "matching") {
    await legacyPacer.beforeField(0,1,current);legacyPacer.check(current);
    const matchingCurrent = () => current() && document.querySelector(".probe-container") === container;
    const applied = await applyMatchingAnswer(container, response.answer, matchingCurrent);
    if (!matchingCurrent()) return;
    if (!applied) {
      const questionSignature = getQuestionSignature(container);
      alert(
        "Matching Question Solution:\n\n" +
          (answers.length ? answers.join("\n") : "No confident matches parsed.") +
          "\n\nPlease input these matches manually, then click high confidence and next. Automation will resume after you move to the next question."
      );

      if (isAutomating) {
        pauseForManualMatchingAndResume(questionSignature);
      }

      return;
    }
  } else if (questionType === "select_text") {
    await legacyPacer.beforeField(0,1,current);legacyPacer.check(current);
    const choices = container.querySelectorAll(
      ".select-text-component .choice.-interactive"
    );

    choices.forEach((choice) => {
      const choiceText = choice.textContent.trim();
      if (!choiceText) return;

      const shouldBeSelected = answers.some((ans) =>
        isAnswerMatch(choiceText, ans)
      );

      if (shouldBeSelected) {
        choice.click();
      }
    });
  } else {
    await fillInAnswersPaced(answers, container,current);
  }

  legacyPacer.check(current);
  if(isAutomating&&!pauseBeforeSubmit)await legacyPacer.afterQuestion(current);
  if (isAutomating) {
    if (pauseBeforeSubmit) {
      waitForElement(".next-button", 120000)
        .then((nextButton) => {
          const observer = new MutationObserver(() => {
            if (nextButton.offsetParent === null) {
              observer.disconnect();
              setTimeout(() => {
                checkForNextStep();
              }, 1000);
            }
          });
          observer.observe(document.body, { childList: true, subtree: true });
        })
        .catch(() => {});
    } else {
      waitForElement(
        getConfidenceSelector(),
        10000
      )
        .then((button) => {
          if(!current())return;button.click();

          setTimeout(() => {
            if(!current())return;checkForCorrectAnswer(container);

            waitForElement(".next-button", 10000)
              .then((nextButton) => {
                if(!current())return;
                advanceMcGrawGradedResult(signature,mine).catch(handleProcessResponseError);
              })
              .catch((error) => {
                console.error("Automation error:", error);
                isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
                clearMatchingPauseWatcher();
                updateButtonState();
              });
          }, 1000);
        })
        .catch((error) => {
          console.error("Automation error:", error);
          isAutomating = false;
  chrome.runtime.sendMessage({type:'mcgrawCancel'}).catch(()=>{});
          clearMatchingPauseWatcher();
          updateButtonState();
        });
    }
  }
}

function addAssistantButton() {
    legacyPacer.attach(document.body);
    const start=()=>{if(isAutomating)return;isAutomating=true;globalThis.StudyMonitor?.clearNotice(); clearMatchingPauseWatcher();checkForNextStep();};
    const stop=()=>{isAutomating=false;waitingForDuplicateCompletion=false;clearMatchingPauseWatcher();chrome.runtime.sendMessage({type:"resetTabTracking"}).catch(()=>{});updateUnifiedStopped(); globalThis.StudyMonitor?.notice('Auto stopped.');};
    globalThis.StudyMonitor?.register({platform:'mcgraw',read:()=>({status:isAutomating?(resultRecoveryStatus||'Waiting for the chatbot or the next question…'):'Ready. Choose Start Auto or Ask AI.',controls:{start:!isAutomating,ask:!isAutomating,stop:isAutomating}}),actions:{start,ask:start,stop}});
}

function parseQuestion() {
  const container = document.querySelector(".probe-container");
  if (!container) {
    alert("No question found on the page.");
    return null;
  }

  const questionType = detectQuestionType(container);

  let questionText = "";
  const promptEl = container.querySelector(".prompt");

  questionText = stablePromptText(promptEl, questionType);

  let options = [];
  if (questionType === "sortable") {
    options = getOrderingItems(container).map(getMatchingChoiceText);
  } else if (questionType === "matching") {
    const prompts = getMatchingRows(container)
      .map((row) => getMatchingPromptText(row))
      .filter(Boolean);
    const choices = dedupeAnswers(
      getMatchingChoiceItems(container)
        .map((item) => getMatchingChoiceText(item))
        .filter(Boolean)
    );
    options = { prompts, choices };
  } else if (questionType === "select_text") {
    options = Array.from(
      container.querySelectorAll(".select-text-component .choice.-interactive")
    )
      .map((el) => el.textContent.trim())
      .filter(Boolean);
  } else if (questionType !== "fill_in_the_blank") {
    container.querySelectorAll(".choiceText").forEach((el) => {
      options.push(el.textContent.trim());
    });
  }

  return {
    type: questionType,
    question: questionText,
    options: options,
    previousCorrection: lastIncorrectQuestion
      ? {
          question: lastIncorrectQuestion,
          correctAnswer: lastCorrectAnswer,
        }
      : null,
  };
}

function waitForElement(selector, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const interval = setInterval(() => {
      const el = document.querySelector(selector);
      if (el) {
        clearInterval(interval);
        resolve(el);
      } else if (Date.now() - startTime > timeout) {
        clearInterval(interval);
        reject(new Error("Element not found: " + selector));
      }
    }, 100);
  });
}

setupMessageListener();
addAssistantButton();
setInterval(()=>{recoverStalledMcGrawResult().catch(handleProcessResponseError);},1000);

if (isAutomating) {
  setTimeout(() => {
    checkForNextStep();
  }, 1000);
}

});
