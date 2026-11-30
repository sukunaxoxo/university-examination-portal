// Centralised, typed, fictional mock datasets. Every page reads these only through src/services.
import { institution } from "@/config/appConfig";
import type {
  AcademicClass, Announcement, AuditLog, Department, Examination, ExamSettings, InstitutionSettings, ManagedUser, Notification,
  PracticeQuiz, Question, QuestionType, Difficulty, Ref, Subject, ExamType, ExamStatus, Role,
} from "@/types/api";

export const DEMO_PASSWORD = "Demo@2026";

/** Deterministic PRNG so mock data is stable between reloads. */
function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const uid = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const D = (iso: string) => new Date(iso).toISOString();
const ref = (x: { id: string; name: string; code?: string }): Ref => (x.code ? { id: x.id, name: x.name, code: x.code } : { id: x.id, name: x.name });

export interface MockAccount { user_id: string; email: string; username: string; password: string }
export interface MockAttemptRecord {
  id: string; exam_id: string; student_id: string; status: "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED" | "EVALUATED" | "ABANDONED";
  started_at: string; deadline_at: string; submitted_at: string | null;
  answers: Record<string, { selected_option_ids: string[]; text_answer: string | null; is_marked_for_review: boolean }>;
  score: number | null;
}
export interface MockPracticeAttempt { id: string; quiz_id: string; student_id: string; started_at: string; finished_at: string | null; score: number | null; total: number }

export interface MockDb {
  departments: Department[]; classes: AcademicClass[]; subjects: Subject[]; users: ManagedUser[]; accounts: MockAccount[];
  questions: Question[]; exams: Examination[]; attempts: MockAttemptRecord[]; practice: PracticeQuiz[]; practiceAttempts: MockPracticeAttempt[];
  announcements: Announcement[]; notifications: (Notification & { user_id: string })[]; audit: AuditLog[]; settings: InstitutionSettings;
  remarks: Record<string, string>;
}

export function buildSeed(now: Date): MockDb {
  const rand = prng(20261129);
  const t = (mins: number) => new Date(now.getTime() + mins * 60000).toISOString();
  const created = D("2026-06-15T05:30:00Z");

  const departments: Department[] = [
    { id: uid("d", 1), name: "Computer Science & Engineering", code: "CSE", description: "Undergraduate and postgraduate programmes in computing.", is_active: true, class_count: 0, subject_count: 0, faculty_count: 0, created_at: created, updated_at: created },
    { id: uid("d", 2), name: "Artificial Intelligence & Analytics", code: "AIA", description: "Programmes in machine learning, data science and analytics.", is_active: true, class_count: 0, subject_count: 0, faculty_count: 0, created_at: created, updated_at: created },
    { id: uid("d", 3), name: "Electronics & Telecommunication", code: "ENTC", description: "Signals, communication systems and embedded design.", is_active: true, class_count: 0, subject_count: 0, faculty_count: 0, created_at: created, updated_at: created },
    { id: uid("d", 4), name: "Mechanical Engineering", code: "MECH", description: "Thermal, design and manufacturing streams.", is_active: false, class_count: 0, subject_count: 0, faculty_count: 0, created_at: created, updated_at: created },
  ];
  const [cse, aia, entc] = [departments[0]!, departments[1]!, departments[2]!];

  const classDefs: [string, Department, string, number][] = [
    ["TY-AIA-9", aia, "B.Tech", 5], ["TY-AIA-8", aia, "B.Tech", 5], ["SY-CSE-4", cse, "B.Tech", 3], ["TY-CSE-2", cse, "B.Tech", 5], ["SY-ENTC-1", entc, "B.Tech", 3], ["FY-MTECH-1", cse, "M.Tech", 1],
  ];
  const classes: AcademicClass[] = classDefs.map(([name, dep, course, sem], i) => ({
    id: uid("c", i + 1), name, department: ref(dep), course, semester: sem, academic_year: "2026-2027", student_count: 0, is_active: true, subject_ids: [], created_at: created, updated_at: created,
  }));
  const [c9, c8, sy4, ty2, entc1] = [classes[0]!, classes[1]!, classes[2]!, classes[3]!, classes[4]!];

  const subjectDefs: [string, string, Department, number, AcademicClass[]][] = [
    ["Database Management Systems", "CS301", aia, 5, [c9, c8, ty2]],
    ["Operating Systems", "CS302", aia, 5, [c9, c8, ty2]],
    ["Computer Networks", "CS303", aia, 5, [c9, ty2]],
    ["Machine Learning", "AI304", aia, 5, [c9, c8]],
    ["Data Structures", "CS201", cse, 3, [sy4]],
    ["Discrete Mathematics", "MA202", cse, 3, [sy4]],
    ["Digital Signal Processing", "ET301", entc, 3, [entc1]],
    ["Software Engineering", "CS305", cse, 5, [ty2]],
  ];
  const subjects: Subject[] = subjectDefs.map(([name, code, dep, sem, cls], i) => ({
    id: uid("s", i + 1), name, code, department: ref(dep), semester: sem, credits: 4 - (i % 2), class_ids: cls.map((c) => c.id), faculty_ids: [], is_active: true,
    description: `${name} for semester ${sem}.`, created_at: created, updated_at: created,
  }));
  for (const s of subjects) for (const cid of s.class_ids) classes.find((c) => c.id === cid)?.subject_ids.push(s.id);
  const [dbms, os, cn, ml, ds, dm, dsp, se] = subjects as [Subject, Subject, Subject, Subject, Subject, Subject, Subject, Subject];

  const users: ManagedUser[] = [];
  const accounts: MockAccount[] = [];
  const mkUser = (n: number, first: string, last: string, role: Role, extra: Partial<ManagedUser>, email?: string): ManagedUser => {
    const username = email ? email.split("@")[0]! : `${first}.${last}`.toLowerCase();
    const u: ManagedUser = {
      id: uid(role === "STUDENT" ? "u" : role === "FACULTY" ? "f" : "a", n), username, email: email ?? `${username}@northfield.example.edu`, first_name: first, last_name: last,
      full_name: `${first} ${last}`, role, status: "ACTIVE", identifier: "", department: null, academic_class: null, course: null, semester: null, academic_year: null,
      designation: null, assignments: [], last_login: D(`2026-11-${String(10 + (n % 18)).padStart(2, "0")}T0${n % 9}:15:00Z`), created_at: created, updated_at: created, ...extra,
    };
    users.push(u);
    accounts.push({ user_id: u.id, email: u.email, username: u.username, password: DEMO_PASSWORD });
    return u;
  };

  const facultyDefs: [string, string, Department, string, [Subject, AcademicClass][]][] = [
    ["Meera", "Nair", aia, "Assistant Professor", [[dbms, c9], [dbms, c8], [ml, c9], [ml, c8]]],
    ["Rohan", "Kulkarni", aia, "Associate Professor", [[os, c9], [os, c8], [os, ty2]]],
    ["Farah", "Siddiqui", aia, "Assistant Professor", [[cn, c9], [cn, ty2]]],
    ["Vikram", "Iyer", cse, "Professor", [[ds, sy4], [dm, sy4], [se, ty2], [dbms, ty2]]],
    ["Ananya", "Bose", entc, "Assistant Professor", [[dsp, entc1]]],
    ["Suresh", "Menon", cse, null as unknown as string, []],
  ];
  const faculty = facultyDefs.map(([first, last, dep, desig, asg], i) =>
    mkUser(i + 1, i === 0 ? "Meera" : first, last, "FACULTY", {
      full_name: `${i < 5 ? "Dr. " : ""}${first} ${last}`, identifier: `FAC-${1024 + i * 7}`, department: ref(dep), designation: desig ?? null,
      assignments: asg.map(([s, c]) => ({ subject: ref(s), academic_class: ref(c) })), status: i === 5 ? "PENDING" : "ACTIVE",
    }, i === 0 ? "faculty.demo@university.test" : undefined),
  );
  for (const f of faculty) for (const a of f.assignments) { const s = subjects.find((x) => x.id === a.subject.id); if (s && !s.faculty_ids.includes(f.id)) s.faculty_ids.push(f.id); }
  const meera = faculty[0]!;

  const admin = mkUser(1, "Kavita", "Rao", "ADMIN", { identifier: "ADM-001", department: null }, "admin.demo@university.test");

  const firstNames = ["Aarav", "Diya", "Kabir", "Ishita", "Arjun", "Sneha", "Vivaan", "Ananya", "Reyansh", "Meher", "Aditya", "Tara", "Krish", "Naina", "Yash", "Pooja", "Siddharth", "Riya", "Omkar", "Zoya", "Neel", "Kavya", "Harsh", "Lavanya", "Pranav", "Sana", "Dev", "Aditi", "Rahul", "Nisha"];
  const lastNames = ["Sharma", "Patil", "Deshmukh", "Joshi", "Reddy", "Gupta", "Khan", "Fernandes", "Mehta", "Chatterjee", "Pillai", "Verma", "Bhosale", "Singh", "Kapoor"];
  const studentClasses = [c9, c9, c9, c9, c9, c9, c9, c9, c9, c9, c8, c8, c8, c8, c8, c8, sy4, sy4, sy4, sy4, ty2, ty2, ty2, ty2, entc1, entc1, entc1, c9, c8, ty2];
  const students = studentClasses.map((cls, i) => {
    const first = firstNames[i] ?? "Student"; const last = i === 0 ? "Sharma" : lastNames[i % lastNames.length] ?? "Rao";
    const dep = departments.find((d) => d.id === cls.department.id)!;
    return mkUser(i + 1, first, last, "STUDENT", {
      identifier: i === 0 ? "CS2026-014" : `${dep.code}2026-${String(100 + i).padStart(3, "0")}`, department: ref(dep), academic_class: ref(cls), course: cls.course,
      semester: cls.semester, academic_year: "2026-2027", status: i === 28 ? "PENDING" : i === 29 ? "SUSPENDED" : i === 27 ? "DEACTIVATED" : "ACTIVE",
    }, i === 0 ? "student.demo@university.test" : i === 28 ? "pending.demo@university.test" : i === 29 ? "suspended.demo@university.test" : undefined);
  });
  for (const c of classes) c.student_count = students.filter((s) => s.academic_class?.id === c.id).length;
  for (const d of departments) {
    d.class_count = classes.filter((c) => c.department.id === d.id).length;
    d.subject_count = subjects.filter((s) => s.department.id === d.id).length;
    d.faculty_count = faculty.filter((f) => f.department?.id === d.id).length;
  }

  // ---------- Questions ----------
  type QDef = [string, Difficulty, QuestionType, string, string[], number[] | string, string];
  const qbank: Record<string, QDef[]> = {
    [dbms.id]: [
      ["Normalization", "EASY", "SINGLE_CHOICE", "Which normal form removes partial dependency?", ["First Normal Form", "Second Normal Form", "Third Normal Form", "Boyce-Codd Normal Form"], [1], "2NF removes partial dependency of non-key attributes on a composite key."],
      ["Transactions", "MEDIUM", "MULTIPLE_CHOICE", "Which of the following are ACID properties?", ["Atomicity", "Concurrency", "Isolation", "Durability"], [0, 2, 3], "ACID: Atomicity, Consistency, Isolation, Durability."],
      ["SQL", "EASY", "TRUE_FALSE", "A PRIMARY KEY column may contain NULL values.", ["True", "False"], [1], "Primary keys are implicitly NOT NULL."],
      ["Indexing", "MEDIUM", "SINGLE_CHOICE", "Which structure is most commonly used for database indexes?", ["Hash table", "B+ tree", "Linked list", "Stack"], [1], "B+ trees keep keys sorted and support range scans."],
      ["Transactions", "HARD", "SINGLE_CHOICE", "Which schedule property guarantees recoverability and avoids cascading aborts?", ["Serializable", "Strict", "Conflict-equivalent", "View-equivalent"], [1], "Strict schedules prevent reading/writing uncommitted data."],
      ["SQL", "MEDIUM", "SHORT_ANSWER", "Name the SQL clause used to filter groups after aggregation.", [], "HAVING", "HAVING filters after GROUP BY."],
      ["ER Modelling", "EASY", "SINGLE_CHOICE", "In an ER diagram, a weak entity set is represented by:", ["A double rectangle", "An ellipse", "A diamond", "A dashed line"], [0], "Weak entities use double rectangles."],
      ["Normalization", "HARD", "TRUE_FALSE", "Every relation in BCNF is also in 3NF.", ["True", "False"], [0], "BCNF is stricter than 3NF."],
    ],
    [os.id]: [
      ["Scheduling", "EASY", "SINGLE_CHOICE", "Which scheduling algorithm can cause starvation of long processes?", ["Round Robin", "Shortest Job First", "FCFS", "Multilevel feedback with ageing"], [1], "SJF favours short jobs."],
      ["Memory", "MEDIUM", "SINGLE_CHOICE", "Belady's anomaly is associated with which page replacement algorithm?", ["LRU", "Optimal", "FIFO", "LFU"], [2], "FIFO may incur more faults with more frames."],
      ["Deadlocks", "MEDIUM", "MULTIPLE_CHOICE", "Which are necessary conditions for deadlock?", ["Mutual exclusion", "Hold and wait", "Preemption", "Circular wait"], [0, 1, 3], "No preemption, not preemption, is a condition."],
      ["Processes", "EASY", "TRUE_FALSE", "Threads of the same process share the same address space.", ["True", "False"], [0], "Threads share code, data and heap."],
      ["Synchronisation", "HARD", "SHORT_ANSWER", "Name the synchronisation primitive with wait() and signal() operations.", [], "Semaphore", "Dijkstra's semaphore."],
      ["Memory", "HARD", "SINGLE_CHOICE", "A TLB is used to speed up:", ["Disk access", "Address translation", "Context switching", "Interrupt handling"], [1], "It caches page table entries."],
    ],
    [cn.id]: [
      ["OSI Model", "EASY", "SINGLE_CHOICE", "Which OSI layer is responsible for routing?", ["Data link", "Network", "Transport", "Session"], [1], "Layer 3 handles routing."],
      ["TCP/IP", "MEDIUM", "TRUE_FALSE", "UDP provides guaranteed in-order delivery.", ["True", "False"], [1], "UDP is connectionless and unreliable."],
      ["Addressing", "MEDIUM", "SINGLE_CHOICE", "How many usable host addresses does a /26 subnet provide?", ["30", "62", "64", "126"], [1], "2^6 − 2 = 62."],
      ["TCP/IP", "HARD", "MULTIPLE_CHOICE", "Which mechanisms does TCP use for congestion control?", ["Slow start", "Congestion avoidance", "ARP", "Fast retransmit"], [0, 1, 3], "ARP is address resolution."],
      ["Application", "EASY", "SHORT_ANSWER", "Which well-known port does HTTPS use?", [], "443", "HTTPS uses TCP 443."],
    ],
    [ml.id]: [
      ["Supervised Learning", "EASY", "SINGLE_CHOICE", "Which algorithm is used for classification?", ["Linear regression", "Logistic regression", "K-means", "PCA"], [1], "Logistic regression models class probability."],
      ["Evaluation", "MEDIUM", "SINGLE_CHOICE", "Which metric is most appropriate for highly imbalanced classes?", ["Accuracy", "F1 score", "Mean squared error", "R²"], [1], "F1 balances precision and recall."],
      ["Regularisation", "MEDIUM", "TRUE_FALSE", "L1 regularisation can drive some weights exactly to zero.", ["True", "False"], [0], "Lasso induces sparsity."],
      ["Unsupervised Learning", "EASY", "MULTIPLE_CHOICE", "Which of these are clustering algorithms?", ["K-means", "DBSCAN", "Random forest", "Agglomerative"], [0, 1, 3], "Random forest is supervised."],
      ["Evaluation", "HARD", "SHORT_ANSWER", "What is the name of the technique that splits data into k folds for validation?", [], "Cross-validation", "k-fold cross-validation."],
      ["Neural Networks", "HARD", "SINGLE_CHOICE", "Which activation function suffers least from vanishing gradients?", ["Sigmoid", "Tanh", "ReLU", "Softmax"], [2], "ReLU has gradient 1 for positive inputs."],
    ],
    [ds.id]: [
      ["Trees", "EASY", "SINGLE_CHOICE", "In-order traversal of a BST yields keys in:", ["Random order", "Sorted order", "Reverse order", "Level order"], [1], "BST in-order gives sorted keys."],
      ["Graphs", "MEDIUM", "SINGLE_CHOICE", "Which traversal uses a queue?", ["DFS", "BFS", "In-order", "Post-order"], [1], "BFS uses a FIFO queue."],
    ],
  };
  const ownerFor = (subjectId: string) => faculty.find((f) => f.assignments.some((a) => a.subject.id === subjectId)) ?? meera;
  const questions: Question[] = [];
  let qn = 1;
  for (const [sid, defs] of Object.entries(qbank)) {
    const s = subjects.find((x) => x.id === sid)!;
    const owner = ownerFor(sid);
    for (const [topic, diff, type, text, opts, correct, expl] of defs) {
      const id = uid("q", qn);
      questions.push({
        id, owner: { id: owner.id, full_name: owner.full_name }, subject: ref(s), topic, difficulty: diff, question_type: type, question_text: text, explanation: expl,
        default_marks: diff === "HARD" ? 3 : 2, is_active: qn % 11 !== 0,
        options: opts.map((o, i) => ({ id: uid(`o${qn}`, i + 1), option_text: o, option_order: i + 1, is_correct: Array.isArray(correct) && correct.includes(i) })),
        correct_text: typeof correct === "string" ? correct : null, usage_count: 0, used_in_locked_exam: false,
        created_at: D(`2026-0${7 + (qn % 3)}-1${qn % 9}T06:00:00Z`), updated_at: D(`2026-11-0${1 + (qn % 9)}T06:00:00Z`),
      });
      qn++;
    }
  }

  // ---------- Examinations ----------
  const defaultSettings: ExamSettings = { shuffle_questions: true, shuffle_options: true, negative_marking: false, negative_mark_value: 0, result_release: "MANUAL", answer_review: "AFTER_PUBLICATION", autosave_seconds: 10, attempt_limit: 1, late_submission: false, pass_percentage: 40 };
  const instructions = [
    "This examination is conducted online under the supervision of the Office of the Controller of Examinations.",
    "The timer is controlled by the university server. Your examination will be submitted automatically when the server deadline is reached.",
    "Answers are saved automatically as you work. A save indicator at the top of the screen shows the status of the last save.",
    "Do not refresh repeatedly or open the examination in multiple tabs. If you lose connectivity, reopen the examination to resume the same attempt.",
    "Use the question palette to move between questions and mark questions for review.",
    "Once submitted, answers cannot be changed. Results are published only after evaluation and approval.",
  ].join("\n");
  type EDef = [string, Subject, AcademicClass[], ExamType, ExamStatus, string, number, number];
  const examDefs: EDef[] = [
    ["Database Management Systems — Internal Assessment 2", dbms, [c9, c8], "INTERNAL", "LIVE", t(-20), 60, 8],
    ["Operating Systems — Mid-Semester Examination", os, [c9, c8], "MIDTERM", "SCHEDULED", D("2026-12-04T04:00:00Z"), 90, 6],
    ["Computer Networks — Unit Quiz 3", cn, [c9], "QUIZ", "SCHEDULED", D("2026-12-08T06:30:00Z"), 30, 5],
    ["Machine Learning — Internal Assessment 1", ml, [c9, c8], "INTERNAL", "PUBLISHED", D("2026-10-14T04:30:00Z"), 60, 6],
    ["Database Management Systems — Internal Assessment 1", dbms, [c9, c8], "INTERNAL", "PUBLISHED", D("2026-09-22T04:30:00Z"), 60, 6],
    ["Operating Systems — Internal Assessment 1", os, [c9, c8, ty2], "INTERNAL", "EVALUATED", D("2026-11-18T05:00:00Z"), 60, 6],
    ["Computer Networks — Internal Assessment 1", cn, [c9, ty2], "INTERNAL", "COMPLETED", D("2026-11-25T05:00:00Z"), 45, 5],
    ["Machine Learning — Practical Viva (Online)", ml, [c9], "PRACTICAL", "CANCELLED", D("2026-11-20T08:00:00Z"), 30, 3],
    ["Database Management Systems — End Semester Mock", dbms, [c9, c8], "END_SEMESTER", "DRAFT", D("2026-12-15T04:00:00Z"), 120, 7],
    ["Machine Learning — Unit Quiz 2", ml, [c9], "QUIZ", "PUBLISHED", D("2026-08-28T06:00:00Z"), 30, 5],
    ["Computer Networks — Unit Quiz 1", cn, [c9], "QUIZ", "PUBLISHED", D("2026-08-12T06:00:00Z"), 30, 4],
    ["Operating Systems — Unit Quiz 1", os, [c9, c8], "QUIZ", "PUBLISHED", D("2026-09-05T06:00:00Z"), 30, 5],
    ["Data Structures — Internal Assessment 1", ds, [sy4], "INTERNAL", "PUBLISHED", D("2026-10-10T05:00:00Z"), 45, 2],
    ["Machine Learning — Mid-Semester Examination", ml, [c9, c8], "MIDTERM", "SCHEDULED", D("2026-12-10T04:00:00Z"), 90, 6],
  ];
  const exams: Examination[] = examDefs.map(([title, s, cls, type, status, start, dur, qcount], i) => {
    const pool = questions.filter((q) => q.subject.id === s.id);
    const qs = pool.slice(0, Math.min(qcount, pool.length)).map((q, k) => ({ question_id: q.id, order: k + 1, marks: q.default_marks }));
    const total = qs.reduce((a, q) => a + q.marks, 0);
    const owner = ownerFor(s.id);
    const startDate = new Date(start);
    const end = status === "LIVE" ? t(100) : new Date(startDate.getTime() + (dur + 30) * 60000).toISOString();
    const assigned = students.filter((st) => cls.some((c) => c.id === st.academic_class?.id) && st.status === "ACTIVE").length;
    const done = ["COMPLETED", "EVALUATED", "PUBLISHED"].includes(status);
    const history: Examination["history"] = [{ at: D("2026-08-01T05:00:00Z"), status: "CREATED", actor: owner.full_name, note: "Examination drafted." }];
    if (status !== "DRAFT") history.push({ at: new Date(startDate.getTime() - 7 * 864e5).toISOString(), status: status === "CANCELLED" ? "CANCELLED" : "SCHEDULED", actor: owner.full_name, note: status === "CANCELLED" ? "Cancelled: lab network maintenance." : "Scheduled for target classes." });
    if (status === "LIVE" || done) history.push({ at: start, status: "LIVE", actor: "System", note: "Availability window opened." });
    if (done) history.push({ at: end, status: "COMPLETED", actor: "System", note: "Availability window closed." });
    if (status === "EVALUATED" || status === "PUBLISHED") history.push({ at: new Date(new Date(end).getTime() + 864e5).toISOString(), status: "EVALUATED", actor: "System", note: "Objective evaluation complete." });
    if (status === "PUBLISHED") history.push({ at: new Date(new Date(end).getTime() + 3 * 864e5).toISOString(), status: "PUBLISHED", actor: owner.full_name, note: "Results released to students." });
    for (const q of qs) { const qq = questions.find((x) => x.id === q.question_id)!; qq.usage_count++; if (status !== "DRAFT") qq.used_in_locked_exam = true; }
    return {
      id: uid("e", i + 1), title, description: `${type === "QUIZ" ? "Short unit quiz" : "Assessment"} covering the prescribed syllabus units for ${s.name}.`, subject: ref(s), classes: cls.map(ref),
      creator: { id: owner.id, full_name: owner.full_name }, department: s.department, exam_type: type, academic_year: "2026-2027", semester: s.semester ?? 5, start_at: start, end_at: end,
      duration_minutes: dur, total_marks: total, question_count: qs.length, status, instructions, settings: { ...defaultSettings, negative_marking: i === 1, negative_mark_value: i === 1 ? 0.5 : 0 },
      questions: qs, assigned_count: assigned, started_count: done ? Math.max(0, assigned - 1) : status === "LIVE" ? Math.floor(assigned / 2) : 0,
      submitted_count: done ? Math.max(0, assigned - 1) : status === "LIVE" ? 2 : 0, pending_evaluation: status === "COMPLETED" ? Math.max(0, assigned - 3) : 0, history,
      created_at: D("2026-08-01T05:00:00Z"), updated_at: D("2026-11-20T05:00:00Z"),
    };
  });

  // ---------- Attempts (official) ----------
  const attempts: MockAttemptRecord[] = [];
  let an = 1;
  for (const e of exams) {
    if (!["COMPLETED", "EVALUATED", "PUBLISHED"].includes(e.status)) continue;
    const eligible = students.filter((st) => e.classes.some((c) => c.id === st.academic_class?.id) && st.status === "ACTIVE");
    eligible.forEach((st, k) => {
      if (k === eligible.length - 1 && eligible.length > 3) return; // one absentee
      const answers: MockAttemptRecord["answers"] = {};
      let score = 0;
      const skill = st.identifier === "CS2026-014" ? 0.82 : 0.45 + rand() * 0.5;
      for (const q of e.questions) {
        const qq = questions.find((x) => x.id === q.question_id)!;
        const ok = rand() < skill;
        const correctIds = qq.options.filter((o) => o.is_correct).map((o) => o.id);
        const wrongId = qq.options.find((o) => !o.is_correct)?.id;
        answers[q.question_id] = { selected_option_ids: qq.question_type === "SHORT_ANSWER" ? [] : ok ? correctIds : wrongId ? [wrongId] : [], text_answer: qq.question_type === "SHORT_ANSWER" ? (ok ? qq.correct_text : "Not sure") : null, is_marked_for_review: false };
        if (ok) score += q.marks;
      }
      const startAt = e.start_at;
      attempts.push({ id: uid("t", an++), exam_id: e.id, student_id: st.id, status: e.status === "COMPLETED" ? "SUBMITTED" : "EVALUATED", started_at: startAt, deadline_at: new Date(new Date(startAt).getTime() + e.duration_minutes * 60000).toISOString(), submitted_at: new Date(new Date(startAt).getTime() + (e.duration_minutes - 8 - (k % 7)) * 60000).toISOString(), answers, score: e.status === "COMPLETED" ? null : score });
    });
  }

  // ---------- Practice ----------
  const practice: PracticeQuiz[] = [
    ["Normalisation drill", dbms, "Normalization", "EASY"], ["Transactions & concurrency", dbms, "Transactions", "HARD"], ["Scheduling and memory", os, "Scheduling", "MEDIUM"],
    ["Subnetting warm-up", cn, "Addressing", "MEDIUM"], ["Model evaluation basics", ml, "Evaluation", "MEDIUM"], ["Deadlocks deep dive", os, "Deadlocks", "HARD"], ["Clustering refresher", ml, "Unsupervised Learning", "EASY"],
  ].map(([title, s, topic, diff], i) => {
    const sub = s as Subject; const pool = questions.filter((q) => q.subject.id === sub.id).slice(0, 4 + (i % 3));
    const owner = ownerFor(sub.id);
    return { id: uid("p", i + 1), title: title as string, subject: ref(sub), topic: topic as string, difficulty: diff as Difficulty, question_count: pool.length, estimated_minutes: pool.length * 2,
      status: i === 6 ? "DRAFT" : i === 5 ? "ARCHIVED" : "ACTIVE", instant_feedback: i % 2 === 0, show_explanations: true, question_ids: pool.map((q) => q.id), attempt_count: 12 + i * 5,
      average_score: 55 + i * 4, owner: { id: owner.id, full_name: owner.full_name }, updated_at: D(`2026-11-1${i}T06:00:00Z`) } satisfies PracticeQuiz;
  });
  const aarav = students[0]!;
  const practiceAttempts: MockPracticeAttempt[] = [
    { id: uid("pa", 1), quiz_id: practice[0]!.id, student_id: aarav.id, started_at: D("2026-11-24T13:10:00Z"), finished_at: D("2026-11-24T13:19:00Z"), score: 4, total: 4 },
    { id: uid("pa", 2), quiz_id: practice[2]!.id, student_id: aarav.id, started_at: D("2026-11-21T14:00:00Z"), finished_at: D("2026-11-21T14:12:00Z"), score: 3, total: 5 },
    { id: uid("pa", 3), quiz_id: practice[3]!.id, student_id: aarav.id, started_at: D("2026-11-16T15:30:00Z"), finished_at: D("2026-11-16T15:40:00Z"), score: 2, total: 5 },
  ];

  // ---------- Announcements ----------
  const annDefs: [string, string, Announcement["category"], Announcement["priority"], Announcement["status"], Announcement["audience"], string, Role][] = [
    ["Revised schedule: Operating Systems mid-semester examination", "The OS mid-semester examination for TY B.Tech moves to 04 Dec 2026, 09:30 IST.", "EXAMINATION", "URGENT", "PUBLISHED", "STUDENTS", "2026-11-27T05:30:00Z", "ADMIN"],
    ["Winter examination session 2026: general instructions", "Read the general instructions for online examinations before the winter session.", "EXAMINATION", "IMPORTANT", "PUBLISHED", "ALL", "2026-11-22T05:30:00Z", "ADMIN"],
    ["Machine Learning IA1 results published", "Results for Machine Learning Internal Assessment 1 are available in the Student Portal.", "RESULTS", "NORMAL", "PUBLISHED", "STUDENTS", "2026-10-20T08:00:00Z", "FACULTY"],
    ["Scheduled portal maintenance on 06 Dec 2026", "The portal will be unavailable from 01:00 to 03:00 IST for scheduled maintenance.", "SYSTEM", "IMPORTANT", "PUBLISHED", "ALL", "2026-11-26T09:00:00Z", "ADMIN"],
    ["Faculty briefing: question bank review window", "All faculty are requested to review question bank entries for the end-semester mock.", "ACADEMIC", "NORMAL", "PUBLISHED", "FACULTY", "2026-11-18T06:00:00Z", "ADMIN"],
    ["Academic calendar 2026–2027 (odd semester)", "The odd semester academic calendar has been approved by the Academic Council.", "ACADEMIC", "NORMAL", "PUBLISHED", "ALL", "2026-07-01T05:00:00Z", "ADMIN"],
    ["Re-examination applications for Semester IV", "Students eligible for re-examination may apply through the department office.", "EXAMINATION", "NORMAL", "PUBLISHED", "STUDENTS", "2026-09-02T05:00:00Z", "ADMIN"],
    ["DBMS lab assessment rubric", "Rubric for the DBMS laboratory assessment for TY-AIA-9 and TY-AIA-8.", "ACADEMIC", "NORMAL", "DRAFT", "CLASSES", "2026-11-28T05:00:00Z", "FACULTY"],
    ["Identity card verification at examination halls", "Carry your university ID card for all in-person practical examinations.", "GENERAL", "NORMAL", "ARCHIVED", "STUDENTS", "2026-06-20T05:00:00Z", "ADMIN"],
  ];
  const announcements: Announcement[] = annDefs.map(([title, summary, category, priority, status, audience, at, role], i) => ({
    id: uid("n", i + 1), title, summary, category, priority, status, audience, audience_class_ids: audience === "CLASSES" ? [c9.id, c8.id] : [],
    body: `${summary}\n\nThis notice is issued by the ${role === "ADMIN" ? "Office of the Controller of Examinations" : "Department of Artificial Intelligence & Analytics"}. Students and staff are advised to read it carefully and follow the instructions issued by their respective departments.\n\nFor clarifications, contact the examination helpdesk during working hours. Queries sent after the stated deadline may not be considered.`,
    visible_from: at, visible_until: null, published_at: status === "DRAFT" ? null : at,
    author: role === "ADMIN" ? { id: admin.id, full_name: admin.full_name, role } : { id: meera.id, full_name: meera.full_name, role },
    attachments: i === 1 ? [{ name: "General-Instructions-Winter-2026.pdf", size_kb: 184 }] : i === 5 ? [{ name: "Academic-Calendar-Odd-2026.pdf", size_kb: 322 }] : [], updated_at: at,
  }));

  // ---------- Notifications ----------
  const live = exams[0]!; const osMid = exams[1]!; const mlIa = exams[3]!;
  const notifications: MockDb["notifications"] = [
    { user_id: aarav.id, id: uid("x", 1), type: "EXAM_SCHEDULED", title: "Examination now open", body: `${live.title} is open until the server deadline.`, created_at: t(-20), is_read: false, link: `/student/examinations/${live.id}` },
    { user_id: aarav.id, id: uid("x", 2), type: "EXAM_CHANGED", title: "Schedule revised", body: `${osMid.title} moved to 04 Dec 2026, 09:30.`, created_at: D("2026-11-27T05:30:00Z"), is_read: false, link: `/student/examinations/${osMid.id}` },
    { user_id: aarav.id, id: uid("x", 3), type: "ANNOUNCEMENT", title: "New announcement", body: "Scheduled portal maintenance on 06 Dec 2026.", created_at: D("2026-11-26T09:00:00Z"), is_read: true, link: `/announcements/${uid("n", 4)}` },
    { user_id: aarav.id, id: uid("x", 4), type: "RESULT_PUBLISHED", title: "Result published", body: `${mlIa.title} result is available.`, created_at: D("2026-10-20T08:00:00Z"), is_read: true, link: "/student/results" },
    { user_id: aarav.id, id: uid("x", 5), type: "ACCOUNT_NOTICE", title: "Profile contact updated", body: "Your phone number was updated on 12 Nov 2026.", created_at: D("2026-11-12T10:00:00Z"), is_read: true, link: "/student/profile" },
    { user_id: meera.id, id: uid("x", 6), type: "SUBMISSION", title: "Submissions arriving", body: `Students have started ${live.title}.`, created_at: t(-15), is_read: false, link: `/faculty/examinations/${live.id}/submissions` },
    { user_id: meera.id, id: uid("x", 7), type: "RESULT_WORKFLOW", title: "Evaluation complete", body: "Objective evaluation complete for ML IA1. Ready to publish.", created_at: D("2026-10-17T06:00:00Z"), is_read: true, link: `/faculty/examinations/${mlIa.id}/results` },
    { user_id: meera.id, id: uid("x", 8), type: "EXAM_CHANGED", title: "Exam schedule change", body: "OS mid-semester moved to 04 Dec — check invigilation overlap.", created_at: D("2026-11-27T05:40:00Z"), is_read: false, link: "/faculty/examinations" },
    { user_id: meera.id, id: uid("x", 9), type: "ANNOUNCEMENT", title: "Question bank review window", body: "Please review question bank entries for the end-semester mock.", created_at: D("2026-11-18T06:00:00Z"), is_read: true, link: "/faculty/questions" },
    { user_id: admin.id, id: uid("x", 10), type: "ACCOUNT_NOTICE", title: "Faculty account awaiting approval", body: "Suresh Menon (CSE) is awaiting approval.", created_at: D("2026-11-28T07:00:00Z"), is_read: false, link: `/admin/users/${faculty[5]!.id}` },
  ];

  // ---------- Audit logs ----------
  const actions: [string, string, AuditLog["outcome"]][] = [
    ["auth.login", "User", "SUCCESS"], ["exam.schedule", "Examination", "SUCCESS"], ["results.publish", "Examination", "SUCCESS"], ["user.create", "User", "SUCCESS"],
    ["auth.login", "User", "FAILED"], ["user.deactivate", "User", "SUCCESS"], ["settings.update", "Settings", "SUCCESS"], ["announcement.publish", "Announcement", "SUCCESS"],
    ["admin.access", "AdminPortal", "DENIED"], ["question.update", "Question", "SUCCESS"], ["attempt.submit", "Attempt", "SUCCESS"], ["exam.cancel", "Examination", "SUCCESS"],
  ];
  const actorPool = [admin, meera, faculty[1]!, aarav, students[3]!, faculty[3]!];
  const audit: AuditLog[] = Array.from({ length: 48 }, (_, i) => {
    const [action, target, outcome] = actions[i % actions.length]!;
    const actor = actorPool[i % actorPool.length]!;
    return { id: uid("l", i + 1), timestamp: new Date(now.getTime() - (i * 5.5 + 0.3) * 3600000).toISOString(), actor: { id: actor.id, full_name: actor.full_name }, actor_role: i % 13 === 12 ? "SYSTEM" : actor.role,
      action, target_type: target, target_label: target === "Examination" ? exams[i % exams.length]!.title : target === "User" ? students[i % students.length]!.full_name : `${target} #${1000 + i}`,
      outcome, ip_address: `10.12.${i % 7}.${20 + i}`, metadata: { request_id: `req_${(91000 + i * 37).toString(16)}`, channel: i % 3 === 0 ? "web" : "api", ...(action === "settings.update" ? { field: "default_duration_minutes" } : {}) } };
  });

  const settings: InstitutionSettings = {
    institution_name: institution.name, display_name: "Examination Portal", academic_year: "2026-2027", timezone: "Asia/Kolkata", default_duration_minutes: 60, default_attempt_limit: 1,
    default_shuffle_questions: true, default_negative_marking: false, default_result_release: "MANUAL", default_answer_review: "AFTER_PUBLICATION", password_min_length: 10, password_requires_symbol: true,
    session_access_minutes: 10, session_refresh_days: 7, notify_on_result_publish: true, notify_on_schedule_change: true, maintenance_banner_enabled: false,
    maintenance_message: "Scheduled maintenance on 06 Dec 2026, 01:00–03:00 IST.", updated_at: D("2026-11-01T05:00:00Z"),
  };

  return { departments, classes, subjects, users, accounts, questions, exams, attempts, practice, practiceAttempts, announcements, notifications, audit, settings, remarks: { [mlIa.id]: "Good grasp of evaluation metrics. Revise regularisation for the mid-semester examination." } };
}
