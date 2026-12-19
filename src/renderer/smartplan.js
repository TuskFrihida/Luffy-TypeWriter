'use strict';
/**
 * SmartPlan: turns a spoken (or typed) ramble into a tidy plan. Pure functions, no dependencies, runs both in
 * the app (global `SmartPlan`) and in Node (unit tests). Everything is local and deterministic.
 *
 *   "Um, so tomorrow I need to review the lecture notes and finish the network assignment, then go for a
 *    run at 6, and also buy groceries. Oh and email the professor, it's urgent."
 *
 *   -> # Tomorrow's Plan
 *      ## University        - [ ] Email the professor, it's urgent   (priority first)
 *                           - [ ] Review the lecture notes
 *                           - [ ] Finish the network assignment
 *      ## Health            - [ ] Go for a run at 6
 *      ## Home & Errands    - [ ] Buy groceries
 *
 * What it does: strips filler and "I need to…" lead-ins, splits run-ons into separate tasks, orders by spoken
 * priority ("first", "urgent", "finally") and by clock/part-of-day cues, groups tasks into sections by topic (or
 * by a spoken "section X"), removes duplicates, and can merge the result into a plan that already exists.
 * English and French vocabulary are built in; unknown words simply fall back to "keep what was said".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SmartPlan = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  /* ------------------------------------------------------------ vocabulary */
  const VERBS = new Set(('review finish complete write read study go call email send buy clean cook prepare practice practise work fix build deploy test check update submit plan organize organise schedule book pay pick drop take make do start begin learn watch listen exercise run walk swim meditate visit meet ask reply research create design draft edit finalize finalise print upload download install wash tidy water feed stretch sleep wake cancel renew return order find get bring wrap fill sign apply register revise memorize memorise solve attend join host record publish post refactor debug implement merge push commit backup back clean mail text message ping remind relax rest cycle jog hike lift train drive fold iron vacuum sweep mop shop grab clear sort file archive tell talk discuss present rehearse proofread translate summarize summarise outline brainstorm sketch paint draw play cleanup unpack pack charge restart reboot reset ' +
    // French infinitives
    'réviser finir terminer écrire lire étudier aller appeler envoyer acheter nettoyer cuisiner préparer travailler réparer faire commencer apprendre regarder courir marcher rendre réserver payer prendre ranger laver répondre rédiger relire téléphoner passer sortir dormir manger').split(/\s+/).filter(Boolean));

  const CATEGORIES = [
    { name: 'University', en: 'study studying lecture lectures assignment assignments homework exam exams class classes course courses professor teacher lab labs thesis essay revision revise quiz school university college semester syllabus tutorial seminar flashcards memorize textbook chapter', fr: 'réviser cours examen devoir devoirs professeur prof fac université école mémoire thèse tp td chapitre' },
    { name: 'Work', en: 'email emails meeting meetings client clients report reports deploy deployment code coding commit bug bugs project presentation slides invoice boss ticket tickets sprint standup pull request refactor debug backlog roadmap proposal contract deadline customer colleague manager interview', fr: 'réunion client rapport projet facture patron déploiement bureau collègue' },
    { name: 'Health', en: 'run running jog jogging exercise gym workout walk swim swimming yoga stretch stretching meditate meditation sleep doctor dentist vitamins hydrate cycling bike hike hiking lift training pilates physio therapy', fr: 'courir course sport gym marcher nager yoga étirements méditer médecin dentiste dormir' },
    { name: 'Home & Errands', en: 'buy groceries grocery shop shopping clean cleaning laundry dishes cook cooking bills mail post parcel pickup repair trash garbage tidy wash vacuum fridge plants car mechanic bank pharmacy errand errands cancel renew', fr: 'acheter courses nettoyer ménage lessive vaisselle cuisiner factures poste colis réparer poubelle ranger laver voiture banque pharmacie' },
    { name: 'Personal', en: 'read reading book novel call mom dad mother father friend friends family birthday gift present journal diary guitar piano practice hobby movie game games draw painting paint music podcast relax date', fr: 'lire livre maman papa ami amis famille anniversaire cadeau journal guitare piano film jeu musique' },
  ].map((c) => ({ name: c.name, words: new Set(`${c.en} ${c.fr}`.split(/\s+/).filter(Boolean)) }));

  const WORD_NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const PARTS_OF_DAY = [
    [/\b(?:before breakfast|at dawn|early morning|first thing)\b/i, 7 * 60], [/\b(?:morning|matin)\b/i, 8 * 60], [/\bbefore lunch\b/i, 11 * 60 + 30],
    [/\b(?:noon|midi)\b/i, 12 * 60], [/\blunch(?:time)?\b/i, 12 * 60 + 30], [/\bafter lunch\b/i, 13 * 60 + 30],
    [/\b(?:afternoon|après-midi|apres-midi)\b/i, 15 * 60], [/\b(?:after work|end of day)\b/i, 17 * 60 + 30], [/\b(?:evening|soir)\b/i, 19 * 60],
    [/\bdinner\b/i, 19 * 60 + 30], [/\b(?:tonight|night)\b/i, 21 * 60], [/\bbefore bed\b/i, 22 * 60 + 30],
  ];

  /* ------------------------------------------------------------ helpers */
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const words = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}'’ -]/gu, ' ').split(/\s+/).filter(Boolean);
  const FILLER = /(?:^|[\s,])(?:um+|uh+|erm+|hmm+|you know|i mean|like,|basically|actually|euh+|ben|bah)(?:\s*,)?(?=[\s,.]|$)/gi;
  const LEAD_IN = /^(?:(?:and|then|also|so|okay|ok|alright|well|oh|now|but|tomorrow|today|tonight|demain|aujourd'hui|et|puis|alors|bon)\b[, ]*)*(?:(?:i|we|you)\s*(?:'ll|’ll|will|need to|needs to|have to|has to|got to|gotta|want to|wanna|should|must|ought to|am going to|'m going to|’m going to|'m gonna|’m gonna|am gonna|would like to|'d like to|’d like to|plan to|am planning to|shall)|(?:i|we) (?:also )?(?:need|have|want) to|don'?t forget to|do not forget to|remember to|make sure (?:to|that i|i)|please|let'?s|let me|add (?:a )?(?:task|todo|to-do|item) (?:to|called)?|(?:je|j'|on) (?:dois|doit|veux|vais|voudrais|vais devoir)\s*|il faut|n'?oublie pas de|n'?oublie pas d'|pense à|(?:first|firstly|secondly|thirdly|second|third|finally|lastly|last|next|after that|afterwards|later|to start|to begin|d'abord|ensuite|enfin|finalement|pour commencer)(?:\s+of all)?|(?:urgent(?:ly)?|asap|top priority|high priority|important|priority|critical|urgent|prioritaire|en urgence)\s*[:,-])(?:[, ]+|$)/i;
  const CONNECTORS = /^(?:(?:and|then|also|so|okay|ok|alright|well|oh|now|but|et|puis|alors|bon|aussi|donc)\b[, ]*)+/i;
  const LAST_CUE = /\b(?:finally|lastly|at the end|last thing|to finish|enfin|finalement|pour finir)\b/i;
  const FIRST_CUE = /\b(?:first(?:ly)?(?: of all)?|to start|to begin|first thing|d'abord|pour commencer)\b/i;
  const PRIORITY_CUE = /\b(?:urgent|urgently|asap|immediately|top priority|high priority|most important|very important|critical|en urgence|prioritaire)\b/i;

  /* ------------------------------------------------------------ clause splitting */
  function stripLead(s) {
    let prev; let out = s.trim();
    do { prev = out; out = out.replace(CONNECTORS, '').trim(); out = out.replace(LEAD_IN, '').trim(); out = out.replace(/^to\s+(?=[a-zà-ÿ])/i, ''); } while (out !== prev);
    return out;
  }
  const startsWithVerb = (s) => { const w = words(stripLead(s))[0]; return !!w && VERBS.has(w); };

  /** "do x and do y": split on "and" only when the right-hand side starts with an action. */
  function splitAnd(p) {
    const andParts = p.split(/\s+(?:and|et)\s+/i);
    const out = [];
    let cur = andParts[0];
    for (let i = 1; i < andParts.length; i++) {
      if (startsWithVerb(andParts[i]) && cur.split(/\s+/).length >= 2) { out.push(cur); cur = andParts[i]; } else cur += ` and ${andParts[i]}`;
    }
    out.push(cur);
    return out;
  }

  function splitClauses(text) {
    const sentences = text.split(/(?<=[.!?؟。])\s+|\s*;\s*|\n+/).map((x) => x.trim()).filter(Boolean);
    const out = [];
    for (const sentence of sentences) {
      // connectors that clearly start a new task
      const parts = sentence.split(/\s*,?\s*\b(?:and then|and after that|and afterwards|and next|then|after that|afterwards|and also|also|plus|et puis|puis|ensuite|et aussi)\b\s*,?\s*/i).filter((p) => p && p.trim());
      for (const p of parts) {
        // "a, b, and c" lists: split only when every later piece is an action
        const commaParts = p.split(/\s*,\s*(?:and\s+|et\s+)?/i).filter((x) => x.trim());
        const pieces = commaParts.length > 1 && commaParts.slice(1).every(startsWithVerb) ? commaParts : [p];
        for (const piece of pieces) out.push(...splitAnd(piece));
      }
    }
    return out;
  }

  /* ------------------------------------------------------------ cues */
  /** Minutes since midnight from a clock or part-of-day cue, or null. */
  function timeOf(s) {
    let m = /\b(?:at|by|around|before|after|until|from|vers|à)?\s*(\d{1,2})(?:[:h](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/i.exec(s);
    if (m) {
      let h = (+m[1]) % 12; if (/p/i.test(m[3])) h += 12;
      return h * 60 + (+m[2] || 0);
    }
    m = /\b(\d{1,2})\s*h\s*(\d{2})?\b/i.exec(s); // 18h30
    if (m && +m[1] < 24) return (+m[1]) * 60 + (+m[2] || 0);
    m = /\b(?:at|by|around|before|until|à)\s+(\d{1,2})(?::(\d{2}))?\b(?!\s*(?:minutes?|mins?|hours?|%|times|pages?|items?))/i.exec(s);
    if (m && +m[1] >= 1 && +m[1] <= 24) {
      let h = +m[1];
      if (h <= 6) h += 12; // "at 6" in a to-do list is almost always the evening
      return h * 60 + (+m[2] || 0);
    }
    m = new RegExp(`\\b(?:at|by|around|before|until)\\s+(${Object.keys(WORD_NUMS).join('|')})\\b(?!\\s*(?:minutes?|hours?))`, 'i').exec(s);
    if (m) { let h = WORD_NUMS[m[1].toLowerCase()]; if (h <= 6) h += 12; return h * 60; }
    for (const [re, mins] of PARTS_OF_DAY) if (re.test(s)) return mins;
    return null;
  }

  function topicOf(text) {
    const toks = words(text);
    let best = null; let bestScore = 0;
    for (const c of CATEGORIES) {
      let score = 0;
      for (const t of toks) if (c.words.has(t)) score++;
      if (score > bestScore) { best = c.name; bestScore = score; }
    }
    return best;
  }

  /* ------------------------------------------------------------ main */
  function cleanTask(raw) {
    let t = raw.replace(FILLER, ' ').replace(/^[\s,;:.-]+/, '').replace(/\s+/g, ' ').trim();
    t = stripLead(t);
    t = t.replace(/[\s,;:.!?。؟-]+$/g, '').replace(/^[\s,;:.-]+/g, '').replace(/\s*,?\s*please$/i, '').replace(/\s*,?\s+(?:at the end|last of all|pour finir)$/i, '').trim();
    return cap(t);
  }

  /**
   * @param {string} input spoken/typed text
   * @returns {{title:string, tasks:Array, sections:Array<{name:string,tasks:Array}>, markdown:string}}
   */
  function arrange(input, opts = {}) {
    const text = String(input || '').replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
    const fr = opts.lang === 'fr' || /\b(?:je dois|il faut|demain|aujourd'hui|ensuite)\b/i.test(text);
    let title = fr ? 'Plan du jour' : "Today's Plan";
    if (/^\s*(?:(?:so|ok|okay|well|alright|now|and|bon|alors|donc)\b[, ]*)*(?:tomorrow|demain)\b/i.test(text)) title = fr ? 'Plan de demain' : "Tomorrow's Plan";

    let sectionNow = null;
    const items = [];
    const seen = new Set();
    let first = true;
    for (const clause0 of splitClauses(text)) {
      let clause = clause0.replace(/[\s.!?؟。]+$/, '');

      // a sentence that is only a title: "My plan for Monday."
      const titleM = /^(?:(?:my|the|today'?s|tomorrow'?s|mon|notre)\s+)?(?:plan|to-?do(?: list)?|agenda|goals?|schedule|programme)(?:\s+(?:for|of|is|du|pour)\s+(.+?))?\s*[:.\-]?\s*$/i.exec(clause);
      if (titleM && first) { title = cap(clause.replace(/[:.\-\s]+$/, '').replace(/^(?:my|the)\s+/i, '')); first = false; continue; }
      first = false;

      // spoken sections: "section university", "new section work:", "under health:"
      const secM = /^(?:(?:new|next)\s+)?(?:section|category|heading|under)\s+([^,:.]{2,30}?)(?:\s*[:,\-]\s*(.*))?$/i.exec(clause) || /^for\s+([\p{L}][\p{L} &']{1,28}):\s*(.*)$/iu.exec(clause);
      if (secM) {
        sectionNow = cap(secM[1].trim());
        if (!secM[2] || !secM[2].trim()) continue;
        clause = secM[2];
      }

      let rank = 0;
      if (PRIORITY_CUE.test(clause)) rank = -2; else if (FIRST_CUE.test(clause)) rank = -1; else if (LAST_CUE.test(clause)) rank = 1;
      const text1 = cleanTask(clause);
      if (text1.length < 2 || !/[\p{L}\p{N}]/u.test(text1)) continue;
      // lone filler words ("okay", "yeah", "that's it")
      if (/^(?:ok(?:ay)?|yeah|yes|right|alright|that'?s (?:it|all)|thank(?:s| you)|done|voilà|c'est tout)$/i.test(text1)) continue;
      const key = text1.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ text: text1, rank, minutes: timeOf(text1), explicit: sectionNow, topic: null, order: items.length });
    }

    // sections: explicit ones win; otherwise group by topic when it genuinely helps
    const anyExplicit = items.some((i) => i.explicit);
    for (const i of items) i.topic = topicOf(i.text);
    let useTopics = false;
    if (!anyExplicit) {
      const topics = new Set(items.map((i) => i.topic).filter(Boolean));
      useTopics = opts.sections !== false && items.length >= 4 && topics.size >= 2;
    }
    for (const i of items) i.section = anyExplicit ? (i.explicit || '') : useTopics ? (i.topic || 'Other') : '';

    // group, keeping first-appearance order of sections
    const order = [];
    const bySection = new Map();
    for (const i of items) {
      if (!bySection.has(i.section)) { bySection.set(i.section, []); order.push(i.section); }
      bySection.get(i.section).push(i);
    }
    if (order.includes('Other')) { order.splice(order.indexOf('Other'), 1); order.push('Other'); }
    const sections = order.map((name) => ({ name, tasks: arrangeWithin(bySection.get(name)) }));
    const tasks = sections.flatMap((s) => s.tasks);

    const lines = [`# ${title}`];
    for (const s of sections) {
      lines.push('');
      if (s.name) lines.push(`## ${s.name}`);
      for (const t of s.tasks) lines.push(`- [ ] ${t.text}`);
    }
    return { title, tasks, sections, markdown: lines.join('\n') + '\n' };
  }

  /** Priority/first/last buckets, then timed tasks reordered chronologically among the slots they occupy. */
  function arrangeWithin(list) {
    const seq = list.slice().sort((a, b) => (a.rank - b.rank) || (a.order - b.order));
    const slots = []; const timed = [];
    seq.forEach((t, idx) => { if (t.minutes != null && t.rank === 0) { slots.push(idx); timed.push(t); } });
    timed.sort((a, b) => (a.minutes - b.minutes) || (a.order - b.order));
    slots.forEach((idx, k) => { seq[idx] = timed[k]; });
    return seq;
  }

  /**
   * Merge an arranged plan into text that is already in the editor: reuse a matching "## Section",
   * otherwise add one. Unsectioned tasks go under "## Quick Tasks" when the plan already has sections.
   */
  function merge(existing, arranged) {
    const cur = String(existing || '').replace(/\s+$/, '');
    if (!cur.trim()) return arranged.markdown;
    const lines = cur.split(/\r?\n/);
    if (!lines.some((l) => /^#\s+\S/.test(l))) lines.unshift(`# ${arranged.title}`, '');
    const hasSections = lines.some((l) => /^##\s+\S/.test(l));
    for (const sec of arranged.sections) {
      const name = sec.name || (hasSections ? 'Quick Tasks' : '');
      const newLines = sec.tasks.map((t) => `- [ ] ${t.text}`);
      if (!name) { lines.push(...newLines); continue; }
      const at = lines.findIndex((l) => /^##\s+/.test(l) && l.replace(/^##\s+/, '').trim().toLowerCase() === name.toLowerCase());
      if (at === -1) { lines.push('', `## ${name}`, ...newLines); continue; }
      let end = lines.length;
      for (let i = at + 1; i < lines.length; i++) if (/^#{1,2}\s/.test(lines[i])) { end = i; break; }
      let ins = end; while (ins > at + 1 && lines[ins - 1].trim() === '') ins--;
      lines.splice(ins, 0, ...newLines);
    }
    return lines.join('\n') + '\n';
  }

  return { arrange, merge, timeOf, topicOf, splitClauses, cleanTask };
}));
