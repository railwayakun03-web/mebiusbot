class MediaJobQueue {
  constructor(concurrency = 2) {
    this.concurrency = Math.max(1, concurrency);
    this.active = 0;
    this.pending = [];
    this.completed = 0;
    this.failed = 0;
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const status = this.getStatus();
    for (const fn of this.listeners) {
      try {
        fn(status);
      } catch {
        // Ignore listener error
      }
    }
  }

  getStatus() {
    return {
      active: this.active,
      pending: this.pending.length,
      concurrency: this.concurrency,
      completed: this.completed,
      failed: this.failed,
    };
  }

  enqueue(label, task) {
    return new Promise((resolve, reject) => {
      if (this.pending.length >= 25) {
        return reject(new Error('Antrean proses media penuh. Coba lagi beberapa saat.'));
      }
      this.pending.push({ label, task, resolve, reject });
      this.emit();
      this._drain();
    });
  }

  _drain() {
    while (this.active < this.concurrency && this.pending.length > 0) {
      const job = this.pending.shift();
      this.active++;
      this.emit();
      Promise.resolve()
        .then(() => job.task())
        .then((res) => {
          this.completed++;
          job.resolve(res);
        })
        .catch((err) => {
          this.failed++;
          job.reject(err);
        })
        .finally(() => {
          this.active--;
          this.emit();
          this._drain();
        });
    }
  }
}

export const mediaQueue = new MediaJobQueue(Number(process.env.MAX_CONCURRENT_MEDIA_JOBS) || 2);
export default mediaQueue;
