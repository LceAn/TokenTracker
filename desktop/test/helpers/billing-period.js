"use strict";

// Match PostgreSQL's start + make_interval(months => n) in a UTC fixture.
// Date.setUTCMonth on Jan 31 otherwise spills into March. Keep the exact
// time of day and leave the preceding event untouched for replay tests.
function termEnd(start, months = 1) {
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + months, 1);
  const last = new Date(end);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  end.setUTCDate(Math.min(day, last.getUTCDate()));
  return end;
}

module.exports = { termEnd };
