/* =====================================================================
   상담 폼 공통 강화 (2026-12-31)
   - 관심/문의 유형 1탭 (선택 항목) · 방문 희망일 칩 (선택 항목)
     · '날짜 직접 선택'을 누를 때만 인라인 미니 달력이 펼쳐짐
       (오늘부터 선택 가능, 지난 날짜 비활성화, 한국어 월/요일, YYYY-MM-DD (요일))
   - 기존 성명·연락처·동의 검증과 제출 로직은 일체 건드리지 않습니다.
   - 선택값은 폼 안 hidden(input[name=inquiry_type], input[name=visit_when])에 담기고,
     window.FE.noteSuffix() 로 기존 메모/관심항목/유입경로 문자에 합쳐 보냅니다.
   ===================================================================== */
(function () {
  'use strict';

  var FORM_SELECTOR = '#interestForm, #leadForm, #vipForm';
  var DEFAULT_TYPES = ['방문 예약', '조건/분양가 문의', '단순 자료 요청'];
  var PARKSIDE_TYPES = ['오피스텔(스위트) 상담', '아파트 예정 알림', '조건/분양가 문의'];
  var VISIT_OPTS = ['이번 주', '주말', '상담 후 결정', '날짜 직접 선택'];
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var MAX_MONTHS_AHEAD = 6;

  var NOTE_LABEL = '문의 유형';

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dayLabel(d) { return ymd(d) + ' (' + WD[d.getDay()] + ')'; }
  function today0() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function isSameDay(a, b) { return !!a && !!b && ymd(a) === ymd(b); }

  function init() {
    var form = document.querySelector(FORM_SELECTOR);
    if (!form || form.querySelector('.fx-block')) return;

    var isParkside = form.id === 'interestForm';
    var types = isParkside ? PARKSIDE_TYPES : DEFAULT_TYPES;
    NOTE_LABEL = isParkside ? '관심 구분' : '문의 유형';

    var today = today0();
    var state = {
      inquiry: '',
      chip: '',   /* 선택된 칩 라벨 ('' | 이번 주 | 주말 | 상담 후 결정 | 날짜 직접 선택) */
      value: '',  /* 실제 전송값 (칩 라벨 또는 YYYY-MM-DD (요일)) */
      date: null,
      viewY: today.getFullYear(),
      viewM: today.getMonth()
    };

    /* ---------- 컨테이너 · hidden ---------- */
    var block = document.createElement('div');
    block.className = 'fx-block';

    var hidInquiry = document.createElement('input');
    hidInquiry.type = 'hidden'; hidInquiry.name = 'inquiry_type'; hidInquiry.value = '';
    var hidVisit = document.createElement('input');
    hidVisit.type = 'hidden'; hidVisit.name = 'visit_when'; hidVisit.value = '';
    block.appendChild(hidInquiry);
    block.appendChild(hidVisit);

    /* ---------- 관심/문의 유형 1탭 ---------- */
    var inqGroup = document.createElement('div');
    inqGroup.className = 'fx-group';
    var inqLabel = document.createElement('p');
    inqLabel.className = 'fx-label';
    inqLabel.id = 'fx-inq-label';
    inqLabel.appendChild(document.createTextNode(NOTE_LABEL + ' '));
    var inqOpt = document.createElement('span');
    inqOpt.className = 'fx-opt';
    inqOpt.textContent = '선택';
    inqLabel.appendChild(inqOpt);
    inqGroup.appendChild(inqLabel);

    var inqChips = document.createElement('div');
    inqChips.className = 'fx-chips';
    inqChips.setAttribute('role', 'radiogroup');
    inqChips.setAttribute('aria-labelledby', 'fx-inq-label');
    var inqBtns = [];
    types.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fx-chip';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.setAttribute('data-fx-type', t);
      b.textContent = t;
      b.addEventListener('click', function () { selectInquiry(t); });
      inqChips.appendChild(b);
      inqBtns.push(b);
    });
    inqGroup.appendChild(inqChips);
    block.appendChild(inqGroup);

    /* ---------- 방문 희망일 칩 + 펼침 달력 ---------- */
    var visitGroup = document.createElement('div');
    visitGroup.className = 'fx-group';
    var visitLabel = document.createElement('p');
    visitLabel.className = 'fx-label';
    visitLabel.id = 'fx-visit-label';
    visitLabel.appendChild(document.createTextNode('방문 희망일 '));
    var visitOpt = document.createElement('span');
    visitOpt.className = 'fx-opt';
    visitOpt.textContent = '선택';
    visitLabel.appendChild(visitOpt);
    visitGroup.appendChild(visitLabel);

    var visitChips = document.createElement('div');
    visitChips.className = 'fx-chips';
    visitChips.setAttribute('role', 'radiogroup');
    visitChips.setAttribute('aria-labelledby', 'fx-visit-label');
    var visitBtns = [];
    VISIT_OPTS.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fx-chip';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.setAttribute('data-fx-visit', v);
      b.textContent = v;
      if (v === '날짜 직접 선택') {
        b.setAttribute('aria-controls', 'fx-cal');
        b.setAttribute('aria-expanded', 'false');
      }
      b.addEventListener('click', function () { selectVisit(v); });
      visitChips.appendChild(b);
      visitBtns.push(b);
    });
    visitGroup.appendChild(visitChips);

    var cal = document.createElement('div');
    cal.className = 'fx-cal';
    cal.id = 'fx-cal';
    cal.hidden = true;

    var calTop = document.createElement('div');
    calTop.className = 'fx-cal__top';
    var prevBtn = document.createElement('button');
    prevBtn.type = 'button'; prevBtn.className = 'fx-cal__nav'; prevBtn.setAttribute('data-fx-nav', '-1');
    prevBtn.setAttribute('aria-label', '이전 달'); prevBtn.textContent = '‹';
    var calTitle = document.createElement('strong');
    calTitle.className = 'fx-cal__title'; calTitle.setAttribute('aria-live', 'polite');
    var nextBtn = document.createElement('button');
    nextBtn.type = 'button'; nextBtn.className = 'fx-cal__nav'; nextBtn.setAttribute('data-fx-nav', '1');
    nextBtn.setAttribute('aria-label', '다음 달'); nextBtn.textContent = '›';
    calTop.appendChild(prevBtn); calTop.appendChild(calTitle); calTop.appendChild(nextBtn);

    var calWd = document.createElement('div');
    calWd.className = 'fx-cal__wd';
    calWd.setAttribute('aria-hidden', 'true');
    WD.forEach(function (w) { var s = document.createElement('span'); s.textContent = w; calWd.appendChild(s); });

    var calGrid = document.createElement('div');
    calGrid.className = 'fx-cal__grid';

    var calPicked = document.createElement('p');
    calPicked.className = 'fx-cal__picked';
    calPicked.setAttribute('aria-live', 'polite');

    cal.appendChild(calTop); cal.appendChild(calWd); cal.appendChild(calGrid); cal.appendChild(calPicked);

    prevBtn.addEventListener('click', function () { moveMonth(-1); });
    nextBtn.addEventListener('click', function () { moveMonth(1); });

    visitGroup.appendChild(cal);
    block.appendChild(visitGroup);

    /* ---------- 폼 안, 동의 영역 바로 앞에 삽입 ---------- */
    var anchor = form.querySelector('.checkbox-group, .consent-area, .consent');
    if (anchor && anchor.parentNode === form) {
      form.insertBefore(block, anchor);
    } else {
      form.appendChild(block);
    }

    /* ---------- 상태 반영 ---------- */
    function syncHidden() {
      hidInquiry.value = state.inquiry;
      hidVisit.value = state.value;
    }

    function selectInquiry(v) {
      state.inquiry = (state.inquiry === v) ? '' : v;
      inqBtns.forEach(function (b) {
        b.setAttribute('aria-checked', String(b.getAttribute('data-fx-type') === state.inquiry));
      });
      syncHidden();
    }

    function paintVisitChips() {
      visitBtns.forEach(function (b) {
        var on = b.getAttribute('data-fx-visit') === state.chip;
        b.setAttribute('aria-checked', String(on));
        if (b.getAttribute('data-fx-visit') === '날짜 직접 선택') {
          b.setAttribute('aria-expanded', String(on && !cal.hidden));
        }
      });
    }

    function selectVisit(v) {
      var deselect = (state.chip === v);
      if (deselect) {
        state.chip = '';
        state.value = '';
        if (v === '날짜 직접 선택') state.date = null;
        cal.hidden = true;
        calPicked.textContent = '';
        paintVisitChips();
        syncHidden();
        return;
      }
      if (v === '날짜 직접 선택') {
        var d = state.date || today0();
        state.viewY = d.getFullYear(); state.viewM = d.getMonth();
        state.chip = v;
        cal.hidden = false;
        state.value = state.date ? dayLabel(state.date) : '';
        calPicked.textContent = state.date ? '선택한 날짜: ' + dayLabel(state.date) : '';
        renderCalendar();
        paintVisitChips();
        syncHidden();
        return;
      }
      state.chip = v;
      state.value = v;
      cal.hidden = true;
      calPicked.textContent = '';
      paintVisitChips();
      syncHidden();
    }

    function moveMonth(delta) {
      var n = new Date(state.viewY, state.viewM + delta, 1);
      var first = new Date(today0().getFullYear(), today0().getMonth(), 1);
      var maxFirst = new Date(today0().getFullYear(), today0().getMonth() + MAX_MONTHS_AHEAD, 1);
      if (n < first || n > maxFirst) return;
      state.viewY = n.getFullYear(); state.viewM = n.getMonth();
      renderCalendar();
    }

    function pickDay(d) {
      if (d < today0()) return;
      state.date = d;
      state.chip = '날짜 직접 선택';
      state.value = dayLabel(d);
      calPicked.textContent = '선택한 날짜: ' + dayLabel(d);
      renderCalendar();
      paintVisitChips();
      syncHidden();
    }

    function renderCalendar() {
      var t = today0();
      var curFirst = new Date(t.getFullYear(), t.getMonth(), 1);
      var maxFirst = new Date(t.getFullYear(), t.getMonth() + MAX_MONTHS_AHEAD, 1);
      var viewFirst = new Date(state.viewY, state.viewM, 1);
      calTitle.textContent = state.viewY + '년 ' + (state.viewM + 1) + '월';
      prevBtn.disabled = viewFirst <= curFirst;
      nextBtn.disabled = viewFirst >= maxFirst;

      calGrid.innerHTML = '';
      var firstWd = viewFirst.getDay();
      var daysInMonth = new Date(state.viewY, state.viewM + 1, 0).getDate();
      var i;
      for (i = 0; i < firstWd; i++) {
        var blank = document.createElement('span');
        blank.className = 'fx-cal__blank';
        blank.setAttribute('aria-hidden', 'true');
        calGrid.appendChild(blank);
      }
      for (i = 1; i <= daysInMonth; i++) {
        (function (day) {
          var d = new Date(state.viewY, state.viewM, day);
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'fx-day';
          b.textContent = String(day);
          b.setAttribute('data-fx-day', ymd(d));
          b.setAttribute('aria-label', state.viewY + '년 ' + (state.viewM + 1) + '월 ' + day + '일 ' + WD[d.getDay()] + '요일');
          if (d < t) {
            b.disabled = true;
            b.classList.add('is-off');
            b.setAttribute('aria-disabled', 'true');
          }
          if (isSameDay(d, t)) b.classList.add('is-today');
          if (isSameDay(d, state.date)) {
            b.classList.add('is-selected');
            b.setAttribute('aria-pressed', 'true');
          }
          b.addEventListener('click', function () { pickDay(d); });
          calGrid.appendChild(b);
        })(i);
      }
    }

    function resetAll() {
      state.inquiry = '';
      state.chip = '';
      state.value = '';
      state.date = null;
      hidInquiry.value = '';
      hidVisit.value = '';
      inqBtns.forEach(function (b) { b.setAttribute('aria-checked', 'false'); });
      cal.hidden = true;
      calPicked.textContent = '';
      paintVisitChips();
    }

    form.addEventListener('reset', function () {
      window.setTimeout(function () { resetAll(); }, 0);
    });

    /* ---------- 공개 API (기존 메모/관심항목/유입경로 문자에 합쳐 보내기용) ---------- */
    window.FE = {
      inquiry: function () { return hidInquiry.value; },
      visit: function () { return hidVisit.value; },
      note: function () {
        var parts = [];
        if (hidInquiry.value) parts.push(NOTE_LABEL + ': ' + hidInquiry.value);
        if (hidVisit.value) parts.push('방문 희망일: ' + hidVisit.value);
        return parts.join(' | ');
      },
      noteSuffix: function () {
        var n = window.FE.note();
        return n ? ' | ' + n : '';
      }
    };
  }

  /* 파크사이드: 기존 Apps Script가 district 필드에 메모를 남기도록,
     제출 직전에 district에 선택값(+유입요약)을 합칩니다.
     (검증·제출 흐름은 건드리지 않고 값만 채워 넣습니다) */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f.querySelector) return;
    var district = f.querySelector('input[name="district"]');
    if (!district) return;
    var note = (window.FE && window.FE.note) ? window.FE.note() : '';
    var summary = '';
    try {
      if (typeof window.psEntryInfo === 'function') summary = window.psEntryInfo().summary || '';
    } catch (err) {}
    if (district.getAttribute('data-fx-base') === null) {
      district.setAttribute('data-fx-base', district.value || '');
    }
    var base = district.getAttribute('data-fx-base') || '';
    district.value = [base, note, summary].filter(function (s) { return !!s; }).join(' | ');
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
