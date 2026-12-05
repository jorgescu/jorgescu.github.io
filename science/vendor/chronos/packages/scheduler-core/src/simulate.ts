import type { Event, Job, Result, Scenario, Segment, Task } from "./types.ts";
import { validate } from "./validate.ts";
type State = "future" | "ready" | "blocked" | "done";
type Work = Job & {
  task: Task;
  state: State;
  waitingSince: number;
  acquired: boolean;
  releasedLock: boolean;
};
type Alarm = { at: number; kind: "release" | "deadline"; job: Work };
const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const tie = (a: Work, b: Work) =>
  a.release - b.release || byId(a.id, b.id) || a.seq - b.seq;
// The entire external calendar is known at admission. A sorted cursor provides stable O(1) removal.
export function simulate(input: unknown): Result {
  const s: Scenario = validate(input);
  const work: Work[] = [],
    calendar: Alarm[] = [],
    events: Event[] = [],
    segments: Segment[] = [];
  for (const task of s.tasks)
    for (let seq = 1, n = task.offset; n < s.horizon; seq++, n += task.T) {
      const j: Work = {
        id: task.id,
        seq,
        nominal: n,
        release: n + (task.jitter?.[(seq - 1) % task.jitter.length] ?? 0),
        deadline: n + task.D,
        start: -1,
        finish: -1,
        executed: 0,
        blockedFor: 0,
        task,
        state: "future",
        waitingSince: 0,
        acquired: false,
        releasedLock: false,
      };
      work.push(j);
      calendar.push(
        { at: j.release, kind: "release", job: j },
        { at: j.deadline, kind: "deadline", job: j },
      );
    }
  calendar.sort(
    (a, b) =>
      a.at - b.at ||
      (a.kind === b.kind ? tie(a.job, b.job) : a.kind === "deadline" ? -1 : 1),
  );
  let time = 0,
    cursor = 0,
    done = 0,
    misses = 0,
    preemptions = 0,
    busy = 0;
  let previous: Work | null = null,
    owner: Work | null = null;
  const ready = new Set<Work>(),
    waiting = new Set<Work>();
  function emit(event: string, j: Work, reason: string) {
    if (events.length >= 60_000)
      throw Error("Trace exceeded the 60,000-event limit.");
    events.push({ time, event, taskId: j.id, seq: j.seq, reason });
  }
  const base = (j: Work) =>
    s.policy === "FP"
      ? j.task.priority
      : s.policy === "RM"
        ? j.task.T
        : j.deadline;
  function choose(): Work | null {
    let donated = Infinity;
    if (s.protocol === "inherit")
      for (const j of waiting) donated = Math.min(donated, base(j));
    const rank = (j: Work) =>
      j === owner ? Math.min(base(j), donated) : base(j);
    let best: Work | null = null;
    for (const j of ready)
      if (
        !best ||
        rank(j) < rank(best) ||
        (rank(j) === rank(best) && tie(j, best) < 0)
      )
        best = j;
    return best;
  }
  function slice(end: number, j: Work | null) {
    const last = segments.at(-1),
      id = j?.id ?? null,
      seq = j?.seq ?? null;
    if (last && last.id === id && last.seq === seq) last.end = end;
    else segments.push({ start: time, end, id, seq });
  }
  while (done < work.length) {
    if (
      owner &&
      owner.executed === owner.task.lock!.at + owner.task.lock!.length
    ) {
      emit("unlock", owner, "Critical section completed.");
      owner.releasedLock = true;
      owner = null;
      for (const j of waiting) {
        j.blockedFor += time - j.waitingSince;
        j.state = "ready";
        ready.add(j);
        emit("unblock", j, "Mutex is free; job can compete for dispatch.");
      }
      waiting.clear();
    }
    if (previous && previous.executed === previous.task.C) {
      previous.finish = time;
      previous.state = "done";
      ready.delete(previous);
      done++;
      emit("finish", previous, "Execution budget exhausted.");
      previous = null;
    }
    while (cursor < calendar.length && calendar[cursor].at === time) {
      const { job: j, kind } = calendar[cursor++];
      if (kind === "release") {
        j.state = "ready";
        ready.add(j);
        emit("release", j, "Job enters the ready queue.");
      } else if (j.state !== "done") {
        misses++;
        emit(
          "deadline_missed",
          j,
          "Absolute deadline reached with unfinished work.",
        );
      } else emit("deadline_met", j, "Job already completed by its deadline.");
    }
    if (done === work.length) break;
    let selected = choose();
    while (
      selected &&
      selected.task.lock &&
      !selected.acquired &&
      selected.executed === selected.task.lock.at
    ) {
      if (owner) {
        selected.state = "blocked";
        selected.waitingSince = time;
        ready.delete(selected);
        waiting.add(selected);
        emit(
          "block",
          selected,
          "Mutex held by " + owner.id + "#" + owner.seq + ".",
        );
        if (s.protocol === "inherit" && base(selected) < base(owner))
          emit(
            "donation",
            owner,
            "Dispatch rank inherited from " +
              selected.id +
              "#" +
              selected.seq +
              ".",
          );
        selected = choose();
      } else {
        owner = selected;
        selected.acquired = true;
        emit("acquire", selected, "Job acquired the mutex.");
      }
    }
    if (previous && previous !== selected && previous.state === "ready") {
      preemptions++;
      emit(
        "preempt",
        previous,
        "CPU reassigned to " + selected?.id + "#" + selected?.seq + ".",
      );
    }
    if (selected && previous !== selected) {
      const first = selected.start < 0;
      if (first) selected.start = time;
      emit(
        first ? "dispatch" : "resume",
        selected,
        "Selected by " + s.policy + " at this scheduling instant.",
      );
    }
    let next = calendar[cursor]?.at ?? Infinity;
    if (selected) {
      let step = selected.task.C - selected.executed;
      const l = selected.task.lock;
      if (l && !selected.acquired)
        step = Math.min(step, l.at - selected.executed);
      if (selected === owner && l)
        step = Math.min(step, l.at + l.length - selected.executed);
      next = Math.min(next, time + step);
    }
    if (!Number.isSafeInteger(next) || next <= time)
      throw Error("Scheduling invariant failed: time must advance.");
    slice(next, selected);
    if (selected) {
      selected.executed += next - time;
      busy += next - time;
    }
    previous = selected;
    time = next;
  }
  const jobs: Job[] = work.map(
    ({
      id,
      seq,
      nominal,
      release,
      deadline,
      finish,
      start,
      executed,
      blockedFor,
    }) => ({
      id,
      seq,
      nominal,
      release,
      deadline,
      finish,
      start,
      executed,
      blockedFor,
    }),
  );
  return {
    source: "simulation",
    jobs,
    events,
    segments,
    end: time,
    misses,
    preemptions,
    busy,
  };
}
