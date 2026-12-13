// Shared by Electron's store and both browser interfaces.
(function (root) {
  function urlsIn(body) {
    const matches = body.match(/https?:\/\/[^\s<>"'）]+/gi) || [];
    return matches.map(url => {
      let balance = 0;
      for (let i = 0; i < url.length; i++) {
        if (url[i] === '(') balance++;
        if (url[i] === ')' && --balance < 0) return url.slice(0, i);
      }
      return url;
    });
  }
  const urlIn = body => urlsIn(body)[0] || '';

  // A sync acknowledgement alone does not change the editable content.
  function editBase(note) {
    return JSON.stringify([note.id, note.body, note.title, note.summary, note.tags,
      !!note.archived, !!note.manual?.deleted]);
  }
  const conflict = '這則紀錄已在其他地方修改。';
  function checkEdit(note, base) {
    if (base !== undefined && (!note || editBase(note) !== base)) throw new Error(conflict);
  }
  function offerCopy(error) {
    return String(error.message).includes(conflict) &&
      root.confirm(conflict + '按「確定」將草稿另存為新紀錄，保留原紀錄。按「取消」繼續編輯草稿。');
  }

  // Match Apps Script validateNote after removing the two device-only fields.
  function tooLarge({dirty, localRevision, ...wire}) {
    return JSON.stringify(wire).length > 45000;
  }
  async function syncBatches(store, send, merge) {
    let copies = 0;
    for (let i = 0; i < 10; i++) {
      const batch = store.all().filter(n => n.dirty && !tooLarge(n)).slice(0, 100);
      if (i && !batch.length) break;
      const result = await send(batch); // Empty first batch still pulls remote changes.
      copies += merge(batch, result);
      if (!result.accepted.length && !result.conflicts.length && batch.length) break;
    }
    const pending = store.all().filter(n => n.dirty);
    const blocked = pending.filter(tooLarge);
    const messages = [];
    if (copies) messages.push('已保留 ' + copies + ' 份衝突副本。');
    if (pending.length) messages.push('還有 ' + pending.length + ' 則待同步。');
    if (blocked.length) messages.push('其中 ' + blocked.length + ' 則過長，請拆分「' +
      (blocked[0].title || blocked[0].body).slice(0, 36) + '」。');
    return {copies, remaining: pending.length, message: messages.join('')};
  }
  const api = {urlsIn, urlIn, editBase, checkEdit, offerCopy, syncBatches};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FluxNoteTools = api;
})(globalThis);
