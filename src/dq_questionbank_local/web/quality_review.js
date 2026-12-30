"use strict";

globalThis.dqQualityReview = {
  forRevision(scope) {
    if (!scope) return null;
    const key = "dq-questionbank:quality:v1:" + JSON.stringify(scope);

    function read() {
      try {
        const values = JSON.parse(localStorage.getItem(key) || "[]");
        return new Set(Array.isArray(values) ? values.filter(value => typeof value === "string") : []);
      } catch {
        return new Set();
      }
    }

    function set(id, reviewed) {
      const values = read();
      if (reviewed) values.add(id);
      else values.delete(id);
      try {
        if (values.size) localStorage.setItem(key, JSON.stringify([...values]));
        else localStorage.removeItem(key);
        return true;
      } catch {
        return false;
      }
    }

    return { key, read, set };
  },
};
