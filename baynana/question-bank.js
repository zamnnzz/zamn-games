(() => {
  'use strict';
  const levels = [200, 400, 600];
  const categories = new Map();
  const byId = new Map();
  let indexRequest;
  let bankRequest;
  async function read(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('question_bank_unavailable');
    return response.json();
  }
  function loadIndex() {
    indexRequest ??= read('question-index.json?v=voice-aac-and-index').then(questions => {
      for (const question of questions) {
        if (!categories.has(question.category)) categories.set(question.category, new Map());
        const tiers = categories.get(question.category);
        if (!tiers.has(question.points)) tiers.set(question.points, []);
        tiers.get(question.points).push(question);
      }
      return true;
    }).catch(() => {
      indexRequest = undefined;
      return false;
    });
    return indexRequest;
  }
  function load() {
    bankRequest ??= Promise.all([loadIndex(), read('questions.json?v=voice-aac-and-index')])
      .then(([indexed, questions]) => {
        if (!indexed) throw new Error('question_index_unavailable');
        for (const question of questions) byId.set(question.id, question);
        return true;
      }).catch(() => {
        bankRequest = undefined;
        return false;
      });
    return bankRequest;
  }

  function roundCount(category, used = new Set()) {
    return Math.min(...levels.map(points => {
      const pool = categories.get(category)?.get(points) || [];
      return Math.floor(pool.filter(question => !used.has(question.id)).length / 2);
    }));
  }

  function canPlay(category) {
    return roundCount(category) > 0;
  }

  function assign(categoryNames, previousIds) {
    return categoryNames.flatMap(category => {
      const tiers = categories.get(category);
      const available = [...(tiers?.values() || [])].flat()
        .map(question => ({ ...question, order: Math.random() }))
        .sort((a, b) => a.order - b.order);
      const slots = [200, 200, 400, 400, 600, 600];
      const result = Array(slots.length).fill(null);
      function fill(predicate) {
        slots.forEach((points, slot) => {
          if (result[slot]) return;
          const index = available.findIndex(question => predicate(question, points));
          if (index >= 0) result[slot] = available.splice(index, 1)[0].id;
        });
      }
      fill((q, points) => !previousIds.has(q.id) && q.points === points);
      fill(q => !previousIds.has(q.id));
      fill((q, points) => q.points === points);
      fill(() => true);
      return result;
    });
  }

  const roundMedia = new Map();
  const mediaPath = source => new URL(source, new URL('/baynana/', location.origin)).href;
  const videoPath = source => /\.(mp4|webm|mov)(?:[?#]|$)/i.test(source);

  function releaseMedia() {
    for (const url of roundMedia.values()) URL.revokeObjectURL(url);
    roundMedia.clear();
  }

  async function preloadMedia(questionIds, played, onProgress) {
    const sources = new Set();
    for (const [index, id] of questionIds.entries()) {
      if (played.has(Math.floor(index / 6) + '-' + index % 6)) continue;
      const question = byId.get(id);
      if (!question) continue;
      const image = question.image;
      const paths = [
        image?.dataUrl || image?.src, image?.originalDataUrl, ...image?.zoomStages || [],
        question.audio?.src, question.video?.src, question.answerVideo?.src,
        ...(question.players || []).map(player => player.image?.dataUrl || player.image?.src)
      ];
      for (const source of paths) {
        if (source && !source.startsWith('data:')) sources.add(mediaPath(source));
      }
    }
    const queue = [...sources].sort((a, b) => Number(videoPath(a)) - Number(videoPath(b)));
    const loaded = new Map();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 180000);
    let next = 0;
    let finished = 0;
    onProgress(finished, queue.length);
    try {
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (!controller.signal.aborted && next < queue.length) {
          const source = queue[next++];
          try {
            const request = new AbortController();
            const abort = () => request.abort();
            const deadline = setTimeout(abort, 12000);
            controller.signal.addEventListener('abort', abort, { once: true });
            try {
              const response = await fetch(source, { signal: request.signal });
              if (!response.ok || response.status === 206) throw new Error('media_unavailable');
              const blob = await response.blob();
              if (!blob.size || request.signal.aborted || /^text\/html/i.test(blob.type)) throw new Error('media_unavailable');
              loaded.set(source, URL.createObjectURL(blob));
            } finally {
              clearTimeout(deadline);
              controller.signal.removeEventListener('abort', abort);
            }
          } catch {
            // Keep the original URL available for a retry when the question opens.
            if (controller.signal.aborted) break;
          } finally {
            onProgress(++finished, queue.length);
          }
        }
      }));
      releaseMedia();
      for (const [source, url] of loaded) roundMedia.set(source, url);
    } catch (error) {
      for (const url of loaded.values()) URL.revokeObjectURL(url);
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  window.BaynanaQuestions = { load, loadIndex, canPlay, roundCount, assign, preloadMedia, releaseMedia, mediaUrl: source => roundMedia.get(mediaPath(source)) || mediaPath(source), get: id => byId.get(id) };
})();
