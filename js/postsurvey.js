/* ============================================
   STEADI — 30-Day Follow-Up Survey (/postsurvey)

   One anonymous row per completed survey, inserted into the
   Supabase table `steadi_post_survey_responses` at the end.
   No personal identifiers are collected or sent.
   ============================================ */

(function () {
  'use strict';

  /* ---------- Supabase configuration ----------
     These two values are the public project URL and the public
     (publishable / anon) key. They are safe to ship in client code.
     Row Level Security allows INSERT only — see
     supabase/migrations/20260903120000_steadi_post_survey_responses.sql
     Never put a service-role key here. */

  var SUPABASE_URL = 'https://rnltahbenbyakvjogafu.supabase.co';
  var SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_0WEpgOtflRtRobADVQc5rQ_O8tn63RP';
  var SURVEY_TABLE = 'steadi_post_survey_responses';
  var SURVEY_VERSION = '30_day_follow_up_v1';

  /* ---------- Question 3 definition ---------- */

  var Q3_AREAS = [
    { field: 'q3_appetite_cravings', label: 'Appetite / cravings' },
    { field: 'q3_weight_management', label: 'Weight / weight management' },
    { field: 'q3_hot_flashes_night_sweats', label: 'Hot flashes / night sweats' },
    { field: 'q3_mood_emotional_steadiness', label: 'Mood / emotional steadiness' },
    { field: 'q3_brain_fog_mental_clarity', label: 'Brain fog / mental clarity' },
    { field: 'q3_sleep', label: 'Sleep' }
  ];

  /* The seven discrete slider positions, in slider order. The numeric
     offsets (-3 to +3) drive the slider mechanics only; the descriptive
     code is what gets stored. "Not applicable" is deliberately not a
     point on the scale — it is a separate control per area. */
  var Q3_SCALE = [
    { offset: -3, value: 'much_worse', label: 'Much worse' },
    { offset: -2, value: 'moderately_worse', label: 'Moderately worse' },
    { offset: -1, value: 'slightly_worse', label: 'Slightly worse' },
    { offset: 0, value: 'no_difference', label: 'No difference' },
    { offset: 1, value: 'slightly_better', label: 'Slightly better' },
    { offset: 2, value: 'moderately_better', label: 'Moderately better' },
    { offset: 3, value: 'much_better', label: 'Much better' }
  ];

  var Q3_NOT_APPLICABLE = 'not_applicable';
  var Q3_UNANSWERED_TEXT = 'Not answered yet';
  var Q3_SELECTED_PREFIX = 'Selected: ';

  /* Current answer per area: a code string, or null while unanswered.
     Deliberately starts empty — no area is given a default position. */
  var q3Answers = {};

  /* Every column the table expects, in a stable order. */
  var ANSWER_FIELDS = [
    'q1_menopause_stage',
    'q2_overall_satisfaction',
    'q3_appetite_cravings',
    'q3_weight_management',
    'q3_hot_flashes_night_sweats',
    'q3_mood_emotional_steadiness',
    'q3_brain_fog_mental_clarity',
    'q3_sleep',
    'q4_most_meaningful_improvement',
    'q5_biggest_change',
    'q6_repurchase_likelihood',
    'q7_repurchase_reason',
    'q8_friend_description',
    'q9_negative_feedback',
    'q10_one_thing_known_for'
  ];

  /* ---------- Elements ---------- */

  var card = document.getElementById('ps-card');
  var steps = Array.prototype.slice.call(document.querySelectorAll('.ps-step'));
  var backBtn = document.getElementById('ps-back');
  var nextBtn = document.getElementById('ps-next');
  var actions = document.getElementById('ps-actions');
  var errorBox = document.getElementById('ps-error');
  var progress = document.getElementById('ps-progress');
  var progressFill = document.getElementById('ps-progress-fill');
  var progressLabel = document.getElementById('ps-progress-label');
  var matrixWrap = document.getElementById('ps-q3-matrix');
  var matrixCount = document.getElementById('ps-q3-count');

  var ORDER = ['welcome', 'q0', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'thanks'];
  var TOTAL_QUESTION_STEPS = 11; /* q0 plus questions 1-10 */

  var currentIndex = 0;
  var visited = ['welcome'];
  var isSubmitting = false;
  var hasSubmitted = false;

  /* ---------- Build Question 3 ---------- */

  function scaleByOffset(offset) {
    for (var i = 0; i < Q3_SCALE.length; i++) {
      if (Q3_SCALE[i].offset === offset) return Q3_SCALE[i];
    }
    return null;
  }

  function buildArea(area) {
    var fieldset = document.createElement('fieldset');
    fieldset.className = 'ps-area';
    fieldset.setAttribute('data-area', area.field);

    var legend = document.createElement('legend');
    legend.className = 'ps-area__legend';
    legend.textContent = area.label;
    fieldset.appendChild(legend);

    var slider = document.createElement('div');
    slider.className = 'ps-slider';

    var track = document.createElement('div');
    track.className = 'ps-slider__track';
    track.setAttribute('aria-hidden', 'true');
    slider.appendChild(track);

    var ticks = document.createElement('div');
    ticks.className = 'ps-slider__ticks';
    ticks.setAttribute('aria-hidden', 'true');
    Q3_SCALE.forEach(function (point) {
      var tick = document.createElement('span');
      tick.className = 'ps-slider__tick';
      if (point.offset === 0) tick.classList.add('ps-slider__tick--center');
      ticks.appendChild(tick);
    });
    slider.appendChild(ticks);

    var range = document.createElement('input');
    range.type = 'range';
    range.className = 'ps-slider__input';
    range.id = area.field + '__range';
    range.min = '-3';
    range.max = '3';
    range.step = '1';
    range.value = '0';
    range.setAttribute('aria-label', area.label + ', compared with before you started Steadi');
    range.setAttribute('aria-valuetext', Q3_UNANSWERED_TEXT);
    slider.appendChild(range);

    var ends = document.createElement('div');
    ends.className = 'ps-slider__ends';
    ends.setAttribute('aria-hidden', 'true');
    ['Much worse', 'No difference', 'Much better'].forEach(function (text) {
      var span = document.createElement('span');
      span.textContent = text;
      ends.appendChild(span);
    });
    slider.appendChild(ends);

    fieldset.appendChild(slider);

    var readout = document.createElement('p');
    readout.className = 'ps-slider__readout';
    readout.id = area.field + '__readout';
    readout.setAttribute('aria-live', 'polite');
    readout.textContent = Q3_UNANSWERED_TEXT;
    fieldset.appendChild(readout);

    var naLabel = document.createElement('label');
    naLabel.className = 'ps-na';
    var naInput = document.createElement('input');
    naInput.type = 'checkbox';
    naInput.id = area.field + '__na';
    naInput.value = Q3_NOT_APPLICABLE;
    var naText = document.createElement('span');
    naText.textContent = 'N/A — not applicable to me';
    naLabel.appendChild(naInput);
    naLabel.appendChild(naText);
    fieldset.appendChild(naLabel);

    /* Using the slider answers the area and clears N/A. */
    function takeSliderValue() {
      var point = scaleByOffset(parseInt(range.value, 10));
      if (!point) return;
      naInput.checked = false;
      q3Answers[area.field] = point.value;
      paintArea(area.field);
      updateNextState();
    }

    range.addEventListener('input', takeSliderValue);
    range.addEventListener('change', takeSliderValue);

    /* A tap or click on the position the slider already sits on changes
       no value, so it fires neither input nor change. Without this, the
       center point — where an unanswered slider starts — would be the
       one answer a respondent could not choose in a single tap, which
       would quietly bias people away from "No difference". Registering
       on pointer release makes all seven positions equally reachable.
       Enter or Space does the same for keyboard users. */
    range.addEventListener('pointerup', takeSliderValue);

    range.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        takeSliderValue();
      }
    });

    /* Choosing N/A answers the area and clears any slider selection. */
    naInput.addEventListener('change', function () {
      if (naInput.checked) {
        q3Answers[area.field] = Q3_NOT_APPLICABLE;
        range.value = '0';
      } else {
        q3Answers[area.field] = null;
        range.value = '0';
      }
      paintArea(area.field);
      updateNextState();
    });

    return fieldset;
  }

  /* Reflects the stored answer for one area back into its controls. */
  function paintArea(field) {
    var fieldset = matrixWrap.querySelector('[data-area="' + field + '"]');
    if (!fieldset) return;

    var range = fieldset.querySelector('.ps-slider__input');
    var readout = fieldset.querySelector('.ps-slider__readout');
    var slider = fieldset.querySelector('.ps-slider');
    var ticks = fieldset.querySelectorAll('.ps-slider__tick');
    var answer = q3Answers[field] || null;

    var onScale = null;
    for (var i = 0; i < Q3_SCALE.length; i++) {
      if (Q3_SCALE[i].value === answer) onScale = Q3_SCALE[i];
    }

    slider.classList.toggle('is-unset', !onScale);
    slider.classList.toggle('is-na', answer === Q3_NOT_APPLICABLE);
    fieldset.classList.toggle('is-answered', !!answer);

    Array.prototype.forEach.call(ticks, function (tick, index) {
      tick.classList.toggle('is-selected', !!onScale && Q3_SCALE[index].offset === onScale.offset);
    });

    if (onScale) {
      range.value = String(onScale.offset);
      range.setAttribute('aria-valuetext', onScale.label);
      readout.textContent = Q3_SELECTED_PREFIX + onScale.label;
    } else if (answer === Q3_NOT_APPLICABLE) {
      range.setAttribute('aria-valuetext', 'Not applicable');
      readout.textContent = Q3_SELECTED_PREFIX + 'Not applicable';
    } else {
      range.setAttribute('aria-valuetext', Q3_UNANSWERED_TEXT);
      readout.textContent = Q3_UNANSWERED_TEXT;
    }

    matrixCount.textContent = answeredAreaCount() + ' of ' + Q3_AREAS.length + ' answered';
  }

  function buildMatrix() {
    Q3_AREAS.forEach(function (area) {
      q3Answers[area.field] = null;
      matrixWrap.appendChild(buildArea(area));
    });
    Q3_AREAS.forEach(function (area) { paintArea(area.field); });
  }

  /* ---------- Helpers ---------- */

  function stepEl(id) {
    for (var i = 0; i < steps.length; i++) {
      if (steps[i].getAttribute('data-step') === id) return steps[i];
    }
    return null;
  }

  function selectedValue(name) {
    var input = card.querySelector('input[name="' + name + '"]:checked');
    return input ? input.value : null;
  }

  function textValue(name) {
    var field = card.querySelector('[name="' + name + '"]');
    return field ? field.value.trim() : '';
  }

  function answeredAreaCount() {
    var count = 0;
    Q3_AREAS.forEach(function (area) {
      if (q3Answers[area.field]) count++;
    });
    return count;
  }

  /* One accessor for every answer, whichever control holds it. */
  function answerFor(field) {
    if (field.indexOf('q3_') === 0) return q3Answers[field] || null;
    var el = card.querySelector('[name="' + field + '"]');
    if (el && el.tagName === 'TEXTAREA') return textValue(field);
    return selectedValue(field);
  }

  function isStepValid(el) {
    var type = el.getAttribute('data-type');
    if (type === 'single') return !!selectedValue(el.getAttribute('data-field'));
    if (type === 'text') return textValue(el.getAttribute('data-field')).length > 0;
    if (type === 'matrix') return answeredAreaCount() === Q3_AREAS.length;
    return true;
  }

  function validationMessage(el) {
    var type = el.getAttribute('data-type');
    if (type === 'text') return 'Please type an answer before continuing. A short answer is fine.';
    if (type === 'matrix') {
      var remaining = Q3_AREAS.length - answeredAreaCount();
      return 'Please answer all six areas before continuing. ' + remaining +
        (remaining === 1 ? ' area is' : ' areas are') + ' still unanswered.';
    }
    return 'Please choose an answer before continuing.';
  }

  function showError(message, allowRetry) {
    errorBox.innerHTML = '';
    var text = document.createElement('span');
    text.textContent = message;
    errorBox.appendChild(text);
    if (allowRetry) {
      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'ps-error__retry';
      retry.textContent = 'Try again';
      retry.addEventListener('click', submitSurvey);
      errorBox.appendChild(document.createElement('br'));
      errorBox.appendChild(retry);
    }
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.innerHTML = '';
  }

  function scrollToTop() {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }

  /* ---------- Rendering ---------- */

  function updateNextLabel() {
    var id = ORDER[currentIndex];
    if (id === 'welcome') {
      nextBtn.textContent = 'Start Survey';
    } else if (id === 'q10' || (id === 'q0' && selectedValue('q0_product_usage') === 'did_not_take')) {
      nextBtn.textContent = 'Submit';
    } else {
      nextBtn.textContent = 'Next';
    }
  }

  function updateNextState() {
    var el = stepEl(ORDER[currentIndex]);
    if (!el) return;
    updateNextLabel();
    var type = el.getAttribute('data-type');
    if (type === 'none') {
      nextBtn.removeAttribute('data-inactive');
      return;
    }
    /* The button is dimmed while the step is incomplete but stays
       genuinely clickable, so anyone who taps it gets a spoken and
       visible explanation instead of a button that does nothing. */
    if (isStepValid(el)) {
      nextBtn.removeAttribute('data-inactive');
      clearError();
    } else {
      nextBtn.setAttribute('data-inactive', 'true');
    }
  }

  function updateProgress(id) {
    var questionIndex = ORDER.indexOf(id);
    if (questionIndex < 1 || id === 'thanks') {
      progress.hidden = true;
      return;
    }
    progress.hidden = false;
    var stepNumber = questionIndex; /* q0 = 1 ... q10 = 11 */
    progressFill.style.width = (stepNumber / TOTAL_QUESTION_STEPS * 100) + '%';
    progressLabel.textContent = 'Step ' + stepNumber + ' of ' + TOTAL_QUESTION_STEPS;
  }

  function render(id) {
    currentIndex = ORDER.indexOf(id);

    steps.forEach(function (el) {
      el.hidden = el.getAttribute('data-step') !== id;
    });

    var el = stepEl(id);

    if (id === 'thanks') {
      actions.hidden = true;
      progress.hidden = true;
      clearError();
    } else {
      actions.hidden = false;
      backBtn.hidden = visited.length < 2;
      clearError();
      updateNextState();
      updateProgress(id);
    }

    scrollToTop();

    /* Move focus to the heading (never a text field, so the mobile
       keyboard does not open on its own), without re-scrolling. */
    var heading = el.querySelector('[tabindex="-1"]');
    if (heading) {
      try { heading.focus({ preventScroll: true }); } catch (e) { heading.focus(); }
    }
  }

  function goTo(id) {
    visited.push(id);
    render(id);
  }

  function goBack() {
    if (visited.length < 2) return;
    visited.pop();
    render(visited[visited.length - 1]);
  }

  /* ---------- Submission ---------- */

  function buildPayload(completedFullSurvey) {
    var payload = {
      survey_version: SURVEY_VERSION,
      completed_full_survey: completedFullSurvey,
      q0_product_usage: selectedValue('q0_product_usage')
    };

    ANSWER_FIELDS.forEach(function (field) {
      payload[field] = completedFullSurvey ? answerFor(field) : null;
    });

    return payload;
  }

  function submitSurvey() {
    if (isSubmitting || hasSubmitted) return;

    var completedFullSurvey = selectedValue('q0_product_usage') !== 'did_not_take';

    isSubmitting = true;
    nextBtn.disabled = true;
    nextBtn.setAttribute('data-inactive', 'true');
    nextBtn.textContent = 'Submitting…';
    backBtn.hidden = true;
    clearError();

    fetch(SUPABASE_URL + '/rest/v1/' + SURVEY_TABLE, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(buildPayload(completedFullSurvey))
    })
      .then(function (response) {
        if (!response.ok) throw new Error('Insert failed with status ' + response.status);
        hasSubmitted = true;
        isSubmitting = false;
        goTo('thanks');
      })
      .catch(function () {
        isSubmitting = false;
        nextBtn.disabled = false;
        nextBtn.removeAttribute('data-inactive');
        nextBtn.textContent = 'Submit';
        backBtn.hidden = visited.length < 2;
        showError('We could not save your answers just now. Your responses are still here — please check your connection and try again.', true);
      });
  }

  /* ---------- Navigation ---------- */

  function handleNext() {
    var id = ORDER[currentIndex];
    var el = stepEl(id);

    if (el.getAttribute('data-type') !== 'none' && !isStepValid(el)) {
      showError(validationMessage(el), false);
      var firstUnanswered = el.querySelector('.ps-area:not(.is-answered)') ||
        el.querySelector('.ps-textarea') ||
        el.querySelector('.ps-option');
      if (firstUnanswered && firstUnanswered.scrollIntoView) {
        firstUnanswered.scrollIntoView({ block: 'center' });
      }
      return;
    }

    clearError();

    if (id === 'welcome') { goTo('q0'); return; }

    if (id === 'q0') {
      if (selectedValue('q0_product_usage') === 'did_not_take') {
        submitSurvey();
      } else {
        goTo('q1');
      }
      return;
    }

    if (id === 'q10') { submitSurvey(); return; }

    goTo(ORDER[currentIndex + 1]);
  }

  /* ---------- Wiring ---------- */

  buildMatrix();

  nextBtn.addEventListener('click', handleNext);
  backBtn.addEventListener('click', goBack);

  card.addEventListener('change', function (event) {
    var target = event.target;
    if (target.type === 'radio') {
      /* Selected-state fallback for browsers without :has(). */
      var group = card.querySelectorAll('input[name="' + target.name + '"]');
      Array.prototype.forEach.call(group, function (input) {
        var wrapper = input.closest('.ps-option');
        if (wrapper) wrapper.classList.toggle('is-selected', input.checked);
      });
    }
    updateNextState();
  });

  card.addEventListener('input', function (event) {
    if (event.target.tagName === 'TEXTAREA') updateNextState();
  });

  /* Enter on a single-select step advances, matching the Next button. */
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter') return;
    if (event.target.tagName === 'TEXTAREA' || event.target.tagName === 'BUTTON') return;
    var el = stepEl(ORDER[currentIndex]);
    if (el && el.getAttribute('data-type') === 'single') {
      event.preventDefault();
      handleNext();
    }
  });

  render('welcome');
})();
