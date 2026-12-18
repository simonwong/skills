'use strict';

const { EventEmitter } = require('node:events');
const remote = require('./remote');

const DEBOUNCE_MS = 500;
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30000;
const JITTER_RATIO = 0.5;

function backoffDelay(attempt) {
  const capped = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS);
  return capped + Math.random() * capped * JITTER_RATIO;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class Syncer extends EventEmitter {
  constructor() {
    super();
    this.notes = new Map();
    this.inflight = new Set();
  }

  edit(noteId, content) {
    const note = this.#note(noteId);
    note.content = content;
    note.dirty = true;
    clearTimeout(note.timer);
    note.timer = setTimeout(() => this.#save(noteId), DEBOUNCE_MS);
    this.#publish(noteId);
  }

  status(noteId) {
    const note = this.notes.get(noteId);
    if (!note) {
      return 'saved';
    }
    if (note.saving > 0) {
      return 'saving';
    }
    if (note.waiting > 0) {
      return 'retrying';
    }
    return note.dirty ? 'dirty' : 'saved';
  }

  async flush() {
    await Promise.all([...this.inflight]);
  }

  #note(noteId) {
    let note = this.notes.get(noteId);
    if (!note) {
      note = {
        content: '',
        dirty: false,
        version: 0,
        timer: undefined,
        saving: 0,
        waiting: 0,
        reported: 'saved',
      };
      this.notes.set(noteId, note);
    }
    return note;
  }

  #publish(noteId) {
    const note = this.#note(noteId);
    const status = this.status(noteId);
    if (status !== note.reported) {
      note.reported = status;
      this.emit('status', noteId, status);
    }
  }

  #save(noteId) {
    const note = this.#note(noteId);
    if (!note.dirty) {
      return;
    }
    const payload = { content: note.content, baseVersion: note.version + 1 };
    const task = this.#send(noteId, payload);
    this.inflight.add(task);
    task.finally(() => this.inflight.delete(task));
  }

  async #send(noteId, payload) {
    const note = this.#note(noteId);
    for (let attempt = 0; ; attempt++) {
      note.saving++;
      this.#publish(noteId);
      let result = null;
      let failure = null;
      try {
        result = await remote.save(noteId, payload.content, payload.baseVersion);
      } catch (err) {
        failure = err;
      }
      note.saving--;
      if (result) {
        note.version = result.version;
        note.dirty = false;
        this.#publish(noteId);
        return;
      }
      const wait = backoffDelay(attempt);
      this.emit('retry', noteId, failure, wait);
      note.waiting++;
      this.#publish(noteId);
      await sleep(wait);
      note.waiting--;
    }
  }
}

module.exports = { Syncer };
