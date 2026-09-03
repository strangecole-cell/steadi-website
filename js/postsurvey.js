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

  var Q3_CHOICES = [
    { value: 'noticeably_worse', display: '−2', label: 'Noticeably worse' },
    { value: 'slightly_worse', display: '−1', label: 'Slightly worse' },
    { value: 'no_difference', display: '0', label: 'No difference' },
    { value: 'slightly_better', display: '+1', label: 'Slightly better' },
    { value: 'noticeably_better', display: '+2', label: 'Noticeably better' },
    { value: 'not_applicable', display: 'N/A', label: 'Not applicable' }
  ];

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

  function buildMatrix() {
    var html = '';
    Q3_AREAS.forEach(function (area) {
      html += '<fieldset class="ps-area" data-area="' + area.field + '">';
      html += '<legend class="ps-area__legend">' + area.label + '</legend>';
      html += '<div class="ps-area__grid">';
      Q3_CHOICES.forEach(function (choice) {
        var id = area.field + '__' + choice.value;
        html += '<label class="ps-pill" for="' + id + '">';
        html += '<input type="radio" id="' + id + '" name="' + area.field + '" value="' + choice.value + '">';
        html += '<span class="ps-pill__value" aria-hidden="true">' + choice.display + '</span>';
        html += '<span class="ps-pill__label">' + choice.label + '</span>';
        html += '</label>';
      });
      html += '</div></fieldset>';
    });
    matrixWrap.innerHTML = html;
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
      if (selectedValue(area.field)) count++;
    });
    return count;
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
      if (!completedFullSurvey) {
        payload[field] = null;
        return;
      }
      var el = card.querySelector('[name="' + field + '"]');
      if (el && el.tagName === 'TEXTAREA') {
        payload[field] = textValue(field);
      } else {
        payload[field] = selectedValue(field);
      }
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
        var wrapper = input.closest('.ps-option, .ps-pill');
        if (wrapper) wrapper.classList.toggle('is-selected', input.checked);
      });
      var area = target.closest('.ps-area');
      if (area) {
        area.classList.add('is-answered');
        matrixCount.textContent = answeredAreaCount() + ' of ' + Q3_AREAS.length + ' answered';
      }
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
